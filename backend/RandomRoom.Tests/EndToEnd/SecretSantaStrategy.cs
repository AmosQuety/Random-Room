using System.Collections.Concurrent;
using System.Text.Json;

namespace RandomRoom.Tests.EndToEnd;

/// <summary>
/// Everyone opens their card; the host draws again until the last draw, then reveals the circle. The secret is who
/// gives to whom: a player may only ever be sent their own card, and nobody may see the circle before the reveal.
/// Size is the number of draws.
/// </summary>
public sealed class SecretSantaStrategy(int draws = 3) : IGameStrategy
{
    private readonly ConcurrentDictionary<(string Player, int Game, int Draw), string> cards = new();

    private int game;

    public string GameType => GameStrategies.SecretSanta;

    public object Setup(int playerCount) => new { note = "Budget UGX 20,000" };

    public async Task<bool> PlayStepAsync(GameTable table)
    {
        var drawn = await table.Host.WaitForAsync(s => s.Status == "Active" && PhaseOf(s) == "drawn", "names to be drawn");
        var draw = DrawOf(drawn);
        game = drawn.SessionNumber;
        await table.AllSeeAsync(s => PhaseOf(s) == "drawn" && DrawOf(s) == draw, $"draw {draw}");

        // Each player reads their card from the response to their own look, as a phone that just opened it would.
        await table.AllActAsync(async (bot, _) =>
        {
            var opened = await bot.ActAsync("look");
            Assert.Equal(draw, DrawOf(opened));
            cards[(bot.Name, opened.SessionNumber, draw)] = opened.Payload.GetProperty("myRecipient").GetString()!;
        });
        AssertOneCircleWithNoMutualPairs(table, game, draw);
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

    private void AssertOneCircleWithNoMutualPairs(GameTable table, int game, int draw)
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
        foreach (var bot in table.Bots)
            foreach (var snapshot in bot.Received)
            {
                var payload = snapshot.Payload;
                if (PhaseOf(snapshot) != "complete" && payload.TryGetProperty("pairs", out var pairs) && pairs.ValueKind != JsonValueKind.Null)
                    leaks.Add($"{bot.Name} was sent the whole circle before the reveal (sequence {snapshot.Sequence})");

                if (payload.TryGetProperty("myRecipient", out var shown) && shown.ValueKind == JsonValueKind.String
                    && cards.TryGetValue((bot.Name, snapshot.SessionNumber, DrawOf(snapshot)), out var own) && own != shown.GetString())
                    leaks.Add($"{bot.Name} was shown a card that is not their own in draw {DrawOf(snapshot)} (sequence {snapshot.Sequence})");
            }
        return leaks;
    }

    private static string PhaseOf(Snapshot s) => s.Payload.GetProperty("phase").GetString()!;

    private static int DrawOf(Snapshot s) => s.Payload.GetProperty("draw").GetInt32();
}
