using System.Collections.Concurrent;
using System.Text.Json;

namespace RandomRoom.Tests.EndToEnd;

/// <summary>
/// Everyone writes a wish list, the host draws, everyone opens their card and sends their person a message; the host
/// draws again until the last draw, then reveals the circle. The secrets are who gives to whom, each wish list and
/// each message: a player may only ever be sent their own card, the wish list of the person they give to, and their
/// own two chats, and nobody may see the circle before the reveal. Size is the number of draws.
/// </summary>
public sealed class SecretSantaStrategy(int draws = 3) : IGameStrategy
{
    private readonly ConcurrentDictionary<(string Player, int Game, int Draw), string> cards = new();
    private readonly ConcurrentDictionary<int, bool> played = new();
    private int game;

    public string GameType => GameStrategies.SecretSanta;

    public object Setup(int playerCount) => new { note = "Bring it wrapped", budget = "UGX 20,000", exchangeDate = "2026-12-31" };

    private static string WishOf(string player) => $"wish-of-{player}";

    private static string MessageFrom(string player, int draw) => $"hello-from-{player}-in-draw-{draw}";

    public async Task<bool> PlayStepAsync(GameTable table)
    {
        var current = await table.Host.WaitForAsync(s => s.Status == "Active" && PhaseOf(s) is "gathering" or "drawn", "the game to open");
        game = current.SessionNumber;
        played[game] = true;
        if (PhaseOf(current) == "gathering")
        {
            await table.AllSeeAsync(s => PhaseOf(s) == "gathering", "the wish lists to open");
            await table.AllActAsync((bot, _) => bot.ActAsync("wish", new { text = WishOf(bot.Name) }));
            await table.Host.ActAsync("draw");
        }

        var drawn = await table.Host.WaitForAsync(s => PhaseOf(s) == "drawn", "names to be drawn");
        var draw = DrawOf(drawn);
        await table.AllSeeAsync(s => PhaseOf(s) == "drawn" && DrawOf(s) == draw, $"draw {draw}");

        // Each player reads their card from the response to their own look, as a phone that just opened it would.
        await table.AllActAsync(async (bot, _) =>
        {
            var opened = await bot.ActAsync("look");
            Assert.Equal(draw, DrawOf(opened));
            var person = opened.Payload.GetProperty("myRecipient").GetString()!;
            cards[(bot.Name, game, draw)] = person;
            Assert.Equal(WishOf(person), opened.Payload.GetProperty("myRecipientWishes").GetString());
            await bot.ActAsync("message", new { to = "person", text = MessageFrom(bot.Name, draw) });
        });
        AssertOneCircleWithNoMutualPairs(table, draw);
        await table.Host.WaitForAsync(s => DrawOf(s) == draw && s.Payload.GetProperty("notLookedYet").GetArrayLength() == 0, "everyone to open their card");

        if (draw < draws)
        {
            await table.Host.ActAsync("redraw");
            await table.AllSeeAsync(s => PhaseOf(s) == "drawn" && DrawOf(s) == draw + 1, $"draw {draw + 1}");
            return false;
        }

        var revealed = await table.Host.ActAsync("reveal");
        var pairs = revealed.Payload.GetProperty("pairs").EnumerateArray()
            .ToDictionary(p => p.GetProperty("giver").GetString()!, p => p.GetProperty("receiver").GetString()!);
        Assert.Equal(table.Bots.ToDictionary(b => b.Name, b => cards[(b.Name, game, draw)]), pairs);
        await table.AllSeeAsync(s => s.IsCompleted, "the game to complete");
        return true;
    }

    private void AssertOneCircleWithNoMutualPairs(GameTable table, int draw)
    {
        var gives = table.Bots.ToDictionary(b => b.Name, b => cards[(b.Name, game, draw)]);
        Assert.Equal(gives.Keys.Order(), gives.Values.Order());
        Assert.All(gives, g => Assert.NotEqual(g.Key, g.Value));
        Assert.All(gives, g => Assert.NotEqual(g.Key, gives[g.Value]));

        var seen = new HashSet<string>();
        var at = table.Bots[0].Name;
        while (seen.Add(at)) at = gives[at];
        Assert.Equal(gives.Count, seen.Count);
    }

    public IReadOnlyList<string> FindLeaks(GameTable table)
    {
        var leaks = new List<string>();
        var names = table.Bots.Select(b => b.Name).ToList();
        foreach (var bot in table.Bots)
            foreach (var snapshot in bot.Received.Where(s => played.ContainsKey(s.SessionNumber)))
            {
                var payload = snapshot.Payload;
                var text = payload.GetRawText();
                var draw = DrawOf(snapshot);
                cards.TryGetValue((bot.Name, snapshot.SessionNumber, draw), out var own);

                if (PhaseOf(snapshot) != "complete" && payload.TryGetProperty("pairs", out var pairs) && pairs.ValueKind != JsonValueKind.Null)
                    leaks.Add($"{bot.Name} was sent the whole circle before the reveal (sequence {snapshot.Sequence})");

                if (payload.TryGetProperty("myPeek", out var peek) && peek.ValueKind != JsonValueKind.Null)
                    leaks.Add($"{bot.Name} was sent every match though the host peek is off (sequence {snapshot.Sequence})");

                if (payload.TryGetProperty("myRecipient", out var shown) && shown.ValueKind == JsonValueKind.String && own is not null && own != shown.GetString())
                    leaks.Add($"{bot.Name} was shown a card that is not their own in draw {draw} (sequence {snapshot.Sequence})");

                foreach (var other in names.Where(n => n != bot.Name))
                {
                    if (text.Contains(WishOf(other)) && own != other)
                        leaks.Add($"{bot.Name} was sent {other}'s wish list without being their Santa (sequence {snapshot.Sequence})");

                    var theirPerson = cards.GetValueOrDefault((other, snapshot.SessionNumber, draw));
                    if (text.Contains(MessageFrom(other, draw)) && theirPerson != bot.Name)
                        leaks.Add($"{bot.Name} was sent a message that {other} wrote to someone else (sequence {snapshot.Sequence})");
                }
            }
        return leaks;
    }

    private static string PhaseOf(Snapshot s) => s.Payload.GetProperty("phase").GetString()!;

    private static int DrawOf(Snapshot s) => s.Payload.GetProperty("draw").GetInt32();
}
