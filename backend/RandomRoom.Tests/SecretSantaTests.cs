using RandomRoom.Api.Games.SecretSanta;
using RandomRoom.Api.Games.Shared;
using RandomRoom.Api.Services;

namespace RandomRoom.Tests;

public class SecretSantaTests
{
    private static readonly string[] Six = ["Amos", "Lydia", "James", "Jacob", "Ruth", "Sam"];

    private static GameHarness NewGame(object? setup = null, string[]? players = null, IRandomChoiceSource? random = null, bool hostPlays = true) =>
        new(d => new SecretSantaEngine(d.Store, d.Random), SecretSantaEngine.Key, setup ?? new { note = "Budget: UGX 20,000" }, players, random ?? new SeededRandom(), hostPlays: hostPlays);

    private static SantaPayload Payload(RoomSnapshot snapshot) => (SantaPayload)snapshot.GamePayload;

    /// <summary>Each player's card, read the way each player's own phone reads it.</summary>
    private static async Task<Dictionary<string, string>> CardsAsync(GameHarness game, IEnumerable<string> players)
    {
        var cards = new Dictionary<string, string>();
        foreach (var p in players) cards[p] = (await game.PayloadAsync<SantaPayload>(p)).MyRecipient!;
        return cards;
    }

    private static void AssertOneCircleWithNoMutualPairs(IReadOnlyList<string> players, Dictionary<string, string> cards)
    {
        Assert.Equal(players.Order(), cards.Keys.Order());
        // Everyone gives once and receives once.
        Assert.Equal(players.Order(), cards.Values.Order());
        foreach (var (giver, receiver) in cards)
        {
            Assert.NotEqual(giver, receiver);
            Assert.NotEqual(giver, cards[receiver]);
        }
        // Following the gifts from anyone visits everyone before coming back: one circle, not several.
        var seen = new HashSet<string>();
        var at = players[0];
        while (seen.Add(at)) at = cards[at];
        Assert.Equal(players.Count, seen.Count);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(5)]
    [InlineData(12)]
    public async Task Every_draw_is_one_circle_where_nobody_gives_to_the_person_who_gives_to_them(int count)
    {
        var players = Enumerable.Range(1, count).Select(i => $"Player{i}").ToArray();
        for (var seed = 1; seed <= 15; seed++)
        {
            using var game = NewGame(players: players, random: new SeededRandom(seed));
            await game.StartAsync();

            AssertOneCircleWithNoMutualPairs(players, await CardsAsync(game, players));
        }
    }

    [Fact]
    public async Task Starting_draws_names_and_shows_the_note()
    {
        using var game = NewGame(players: Six);
        var view = Payload(await game.StartAsync());

        Assert.Equal(SecretSantaEngine.Drawn, view.Phase);
        Assert.Equal("Budget: UGX 20,000", view.Note);
        Assert.Equal(1, view.Draw);
        Assert.Equal(6, view.CircleSize);
        Assert.True(view.InCircle);
        Assert.Equal(Six.Order(), view.NotLookedYet.Order());
    }

    [Fact]
    public async Task Each_player_sees_only_their_own_person_and_the_public_view_sees_nobody()
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();
        var cards = await CardsAsync(game, Six);

        foreach (var p in Six)
        {
            var view = await game.PayloadAsync<SantaPayload>(p);
            Assert.Equal(cards[p], view.MyRecipient);
            Assert.Null(view.Pairs);
        }

        var outsider = Payload(await game.PublicSnapshotAsync());
        Assert.Null(outsider.MyRecipient);
        Assert.Null(outsider.Pairs);
        Assert.False(outsider.InCircle);
    }

    [Fact]
    public async Task A_room_of_two_is_refused_because_two_people_could_only_give_to_each_other()
    {
        var error = await GameHarness.RejectedAsync(() => Task.Run(() => NewGame(players: ["Amos", "Lydia"]).Dispose()));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    [Fact]
    public async Task Three_seats_with_a_refereeing_host_is_refused_because_only_two_would_draw()
    {
        var error = await GameHarness.RejectedAsync(() => Task.Run(() => NewGame(players: ["Amos", "Lydia", "James"], hostPlays: false).Dispose()));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    [Fact]
    public async Task Opening_a_card_is_counted_once_and_tells_others_only_who_has_looked()
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();

        await game.ActAsync("Lydia", "look");
        var again = Payload(await game.ActAsync("Lydia", "look"));

        Assert.True(again.ILooked);
        Assert.DoesNotContain("Lydia", again.NotLookedYet);
        Assert.Equal(5, again.NotLookedYet.Count);
        Assert.False((await game.PayloadAsync<SantaPayload>("Amos")).ILooked);
    }

    [Fact]
    public async Task The_host_can_draw_again_which_clears_who_has_looked()
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();
        await game.ActAsync("Lydia", "look");

        var view = Payload(await game.ActAsync("Amos", "redraw"));

        Assert.Equal(2, view.Draw);
        Assert.Equal(6, view.NotLookedYet.Count);
        AssertOneCircleWithNoMutualPairs(Six, await CardsAsync(game, Six));
    }

    [Theory]
    [InlineData("redraw")]
    [InlineData("reveal")]
    public async Task Only_the_host_can_draw_again_or_reveal(string action)
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Lydia", action));

        Assert.Equal(RuleViolation.Forbidden, error.Violation);
    }

    [Fact]
    public async Task Revealing_shows_everyone_the_whole_circle_and_ends_the_game()
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();
        var cards = await CardsAsync(game, Six);

        var view = Payload(await game.ActAsync("Amos", "reveal"));

        Assert.Equal(Phases.Complete, view.Phase);
        Assert.Equal(6, view.Pairs!.Count);
        Assert.All(view.Pairs, pair => Assert.Equal(cards[pair.Giver], pair.Receiver));
        Assert.NotNull(Payload(await game.PublicSnapshotAsync()).Pairs);
        Assert.Equal(RandomRoom.Api.Domain.SessionStatus.Completed, (await game.SnapshotAsync("Ruth")).Session.Status);
    }

    [Fact]
    public async Task Names_cannot_be_drawn_again_after_the_reveal()
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();
        await game.ActAsync("Amos", "reveal");

        await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "redraw"));
    }

    [Fact]
    public async Task A_refereeing_host_is_left_out_of_the_draw_and_still_runs_it()
    {
        using var game = NewGame(players: Six, hostPlays: false);
        await game.StartAsync();
        var players = Six[1..];

        var host = await game.PayloadAsync<SantaPayload>("Amos");
        Assert.False(host.InCircle);
        Assert.Null(host.MyRecipient);
        Assert.Equal(5, host.CircleSize);
        AssertOneCircleWithNoMutualPairs(players, await CardsAsync(game, players));

        await game.ActAsync("Amos", "redraw");
        Assert.Equal(Phases.Complete, Payload(await game.ActAsync("Amos", "reveal")).Phase);
    }

    [Fact]
    public async Task The_draw_survives_a_restart()
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();
        var before = await CardsAsync(game, Six);

        using var reopened = game.Reopen();

        Assert.Equal(before, await CardsAsync(reopened, Six));
    }

    [Theory]
    [InlineData("long")]
    [InlineData("number")]
    public async Task A_bad_note_is_refused_at_setup(string kind)
    {
        object setup = kind == "long" ? new { note = new string('x', SecretSantaEngine.MaxNoteLength + 1) } : new { note = 5 };

        var error = await GameHarness.RejectedAsync(() => Task.Run(() => NewGame(setup, Six).Dispose()));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    [Fact]
    public async Task The_note_is_optional()
    {
        using var game = NewGame(new { }, Six);

        Assert.Equal("", Payload(await game.StartAsync()).Note);
    }

    [Fact]
    public async Task An_unknown_action_is_refused()
    {
        using var game = NewGame(players: Six);
        await game.StartAsync();

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "peek"));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }
}
