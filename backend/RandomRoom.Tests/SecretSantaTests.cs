using System.Text.Json;
using RandomRoom.Api.Games.SecretSanta;
using RandomRoom.Api.Games.Shared;
using RandomRoom.Api.Services;

namespace RandomRoom.Tests;

public class SecretSantaTests
{
    private static readonly string[] Six = ["Amos", "Lydia", "James", "Jacob", "Ruth", "Sam"];

    private static GameHarness NewGame(object? setup = null, string[]? players = null, IRandomChoiceSource? random = null, bool hostPlays = true) =>
        new(d => new SecretSantaEngine(d.Store, d.Random), SecretSantaEngine.Key, setup ?? new { note = "Bring it wrapped" }, players ?? Six, random ?? new SeededRandom(), hostPlays: hostPlays);

    private static SantaPayload Payload(RoomSnapshot snapshot) => (SantaPayload)snapshot.GamePayload;

    private static async Task<SantaPayload> StartAndDrawAsync(GameHarness game)
    {
        await game.StartAsync();
        return Payload(await game.ActAsync(game.Host, "draw"));
    }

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
        Assert.Equal(players.Order(), cards.Values.Order());
        foreach (var (giver, receiver) in cards)
        {
            Assert.NotEqual(giver, receiver);
            Assert.NotEqual(giver, cards[receiver]);
        }
        var seen = new HashSet<string>();
        var at = players[0];
        while (seen.Add(at)) at = cards[at];
        Assert.Equal(players.Count, seen.Count);
    }

    // ---- the draw ----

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
            await StartAndDrawAsync(game);

            AssertOneCircleWithNoMutualPairs(players, await CardsAsync(game, players));
        }
    }

    [Fact]
    public async Task Starting_opens_the_wish_lists_and_the_host_draws_when_ready()
    {
        using var game = NewGame(new { note = "Bring it wrapped", budget = "UGX 20,000", exchangeDate = "2026-12-31" });
        var started = Payload(await game.StartAsync());

        Assert.Equal(SecretSantaEngine.Gathering, started.Phase);
        Assert.Null(started.MyRecipient);
        Assert.Equal("UGX 20,000", started.Budget);
        Assert.Equal("2026-12-31", started.ExchangeDate);

        var drawn = Payload(await game.ActAsync("Amos", "draw"));
        Assert.Equal(SecretSantaEngine.Drawn, drawn.Phase);
        Assert.Equal(1, drawn.Draw);
        Assert.Equal(6, drawn.CircleSize);
        Assert.Equal(Six.Order(), drawn.NotLookedYet.Order());
    }

    [Fact]
    public async Task Each_player_sees_only_their_own_person_and_the_public_view_sees_nobody()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);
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
        Assert.Null(outsider.MyExclusions);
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
        using var game = NewGame();
        await StartAndDrawAsync(game);

        await game.ActAsync("Lydia", "look");
        var again = Payload(await game.ActAsync("Lydia", "look"));

        Assert.True(again.MyCardOpened);
        Assert.Equal(5, again.NotLookedYet.Count);
        Assert.False((await game.PayloadAsync<SantaPayload>("Amos")).MyCardOpened);
    }

    [Fact]
    public async Task The_host_can_draw_again_which_clears_who_has_looked()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);
        await game.ActAsync("Lydia", "look");

        var view = Payload(await game.ActAsync("Amos", "redraw"));

        Assert.Equal(2, view.Draw);
        Assert.Equal(6, view.NotLookedYet.Count);
        AssertOneCircleWithNoMutualPairs(Six, await CardsAsync(game, Six));
    }

    [Theory]
    [InlineData("draw")]
    [InlineData("exclude")]
    [InlineData("include")]
    public async Task Only_the_host_can_prepare_and_draw(string action)
    {
        using var game = NewGame();
        await game.StartAsync();

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Lydia", action, new { a = "Ruth", b = "Sam" }));

        Assert.Equal(RuleViolation.Forbidden, error.Violation);
    }

    [Theory]
    [InlineData("redraw")]
    [InlineData("reveal")]
    public async Task Only_the_host_can_draw_again_or_reveal(string action)
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Lydia", action));

        Assert.Equal(RuleViolation.Forbidden, error.Violation);
    }

    [Fact]
    public async Task Names_cannot_be_drawn_twice_with_draw()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);

        await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "draw"));
    }

    [Fact]
    public async Task Revealing_shows_everyone_the_whole_circle_and_ends_the_game()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);
        var cards = await CardsAsync(game, Six);

        var view = Payload(await game.ActAsync("Amos", "reveal"));

        Assert.Equal(Phases.Complete, view.Phase);
        Assert.All(view.Pairs!, pair => Assert.Equal(cards[pair.Giver], pair.Receiver));
        Assert.NotNull(Payload(await game.PublicSnapshotAsync()).Pairs);
        Assert.Equal(RandomRoom.Api.Domain.SessionStatus.Completed, (await game.SnapshotAsync("Ruth")).Session.Status);
        await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "redraw"));
    }

    [Fact]
    public async Task A_refereeing_host_is_left_out_of_the_draw_and_still_runs_it()
    {
        using var game = NewGame(hostPlays: false);
        await StartAndDrawAsync(game);
        var players = Six[1..];

        var host = await game.PayloadAsync<SantaPayload>("Amos");
        Assert.False(host.MyInCircle);
        Assert.Null(host.MyRecipient);
        Assert.Equal(5, host.CircleSize);
        AssertOneCircleWithNoMutualPairs(players, await CardsAsync(game, players));

        await game.ActAsync("Amos", "redraw");
        Assert.Equal(Phases.Complete, Payload(await game.ActAsync("Amos", "reveal")).Phase);
    }

    [Fact]
    public async Task The_draw_survives_a_restart()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);
        var before = await CardsAsync(game, Six);

        using var reopened = game.Reopen();

        Assert.Equal(before, await CardsAsync(reopened, Six));
    }

    [Fact]
    public async Task An_unknown_action_is_refused()
    {
        using var game = NewGame();
        await game.StartAsync();

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "peek"));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    // ---- exclusions ----

    [Fact]
    public async Task Excluded_pairs_never_give_to_each_other_in_either_direction()
    {
        for (var seed = 1; seed <= 20; seed++)
        {
            using var game = NewGame(random: new SeededRandom(seed));
            await game.StartAsync();
            await game.ActAsync("Amos", "exclude", new { a = "Amos", b = "Lydia" });
            await game.ActAsync("Amos", "exclude", new { a = "James", b = "Jacob" });
            await game.ActAsync("Amos", "draw");

            var cards = await CardsAsync(game, Six);
            AssertOneCircleWithNoMutualPairs(Six, cards);
            Assert.NotEqual("Lydia", cards["Amos"]);
            Assert.NotEqual("Amos", cards["Lydia"]);
            Assert.NotEqual("Jacob", cards["James"]);
            Assert.NotEqual("James", cards["Jacob"]);
        }
    }

    [Fact]
    public async Task Only_the_host_sees_the_exclusions_and_can_remove_one()
    {
        using var game = NewGame();
        await game.StartAsync();

        var host = Payload(await game.ActAsync("Amos", "exclude", new { a = "Lydia", b = "Amos" }));
        Assert.Equal([new SantaExclusion("Amos", "Lydia")], host.MyExclusions!);
        Assert.Null((await game.PayloadAsync<SantaPayload>("Ruth")).MyExclusions);

        var removed = Payload(await game.ActAsync("Amos", "include", new { a = "Amos", b = "Lydia" }));
        Assert.Empty(removed.MyExclusions!);
    }

    [Fact]
    public async Task An_exclusion_that_leaves_no_possible_circle_is_refused()
    {
        using var game = NewGame(players: ["Amos", "Lydia", "James", "Jacob"]);
        await game.StartAsync();
        // In a circle of four, Amos's two neighbours are the person he gives to and the one he gets from. Keeping him
        // apart from Lydia leaves James and Jacob for those two places, so James cannot be ruled out as well.
        await game.ActAsync("Amos", "exclude", new { a = "Amos", b = "Lydia" });

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "exclude", new { a = "Amos", b = "James" }));

        Assert.Equal(RuleViolation.Conflict, error.Violation);
        Assert.Contains("no way to draw", error.Message);
    }

    [Theory]
    [InlineData("Amos", "Amos")]
    [InlineData("Amos", "Nobody")]
    public async Task An_exclusion_needs_two_different_players(string a, string b)
    {
        using var game = NewGame();
        await game.StartAsync();

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "exclude", new { a, b }));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    [Fact]
    public async Task Exclusions_cannot_change_after_the_draw()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);

        await GameHarness.RejectedAsync(() => game.ActAsync("Amos", "exclude", new { a = "Ruth", b = "Sam" }));
    }

    [Fact]
    public void The_circle_search_gives_up_cleanly_when_no_circle_exists()
    {
        // Amos may give to nobody but Lydia, and get from nobody but Lydia: only a mutual pair would work.
        var players = new[] { "Amos", "Lydia", "James", "Jacob" };
        var exclusions = new[] { SantaExclusion.Of("Amos", "James"), SantaExclusion.Of("Amos", "Jacob") };

        Assert.Null(SecretSantaEngine.FindCircle(players, exclusions, new HashSet<SantaPair>(), new SeededRandom()));
    }

    // ---- wish lists ----

    [Fact]
    public async Task A_wish_list_is_seen_by_its_writer_and_their_Santa_only()
    {
        using var game = NewGame();
        await game.StartAsync();
        await game.ActAsync("Lydia", "wish", new { text = "Books, anything by Chimamanda" });
        await game.ActAsync("Amos", "draw");
        var cards = await CardsAsync(game, Six);
        var santa = cards.Single(c => c.Value == "Lydia").Key;

        Assert.Equal("Books, anything by Chimamanda", (await game.PayloadAsync<SantaPayload>("Lydia")).MyWishes);
        Assert.Equal("Books, anything by Chimamanda", (await game.PayloadAsync<SantaPayload>(santa)).MyRecipientWishes);
        foreach (var other in Six.Where(p => p != santa && p != "Lydia"))
            Assert.DoesNotContain("Chimamanda", JsonSerializer.Serialize(await game.PayloadAsync<SantaPayload>(other)));
        Assert.Equal(["Lydia"], (await game.PayloadAsync<SantaPayload>("Ruth")).WithWishes);
    }

    [Fact]
    public async Task A_wish_list_can_be_changed_after_the_draw_and_cleared()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);

        await game.ActAsync("Ruth", "wish", new { text = "Socks" });
        Assert.Equal("Warm socks", Payload(await game.ActAsync("Ruth", "wish", new { text = "Warm socks" })).MyWishes);

        var cleared = Payload(await game.ActAsync("Ruth", "wish", new { text = "" }));
        Assert.Equal("", cleared.MyWishes);
        Assert.Empty(cleared.WithWishes);
    }

    [Fact]
    public async Task A_wish_list_that_is_too_long_is_refused()
    {
        using var game = NewGame();
        await game.StartAsync();

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Ruth", "wish", new { text = new string('x', SecretSantaEngine.MaxWishLength + 1) }));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    // ---- anonymous messages ----

    [Fact]
    public async Task A_Santa_and_their_person_can_message_without_the_Santa_being_named()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);
        var cards = await CardsAsync(game, Six);
        var santa = cards.Single(c => c.Value == "Lydia").Key;

        await game.ActAsync(santa, "message", new { to = "person", text = "What size shoes do you wear?" });
        await game.ActAsync("Lydia", "message", new { to = "santa", text = "Size 38, thank you!" });

        var asSanta = await game.PayloadAsync<SantaPayload>(santa);
        Assert.Equal([new SantaChatLine(true, "What size shoes do you wear?"), new SantaChatLine(false, "Size 38, thank you!")], asSanta.MyChatWithPerson);

        var asLydia = await game.PayloadAsync<SantaPayload>("Lydia");
        Assert.Equal([new SantaChatLine(false, "What size shoes do you wear?"), new SantaChatLine(true, "Size 38, thank you!")], asLydia.MyChatWithSanta);
        Assert.DoesNotContain(santa, JsonSerializer.Serialize(asLydia.MyChatWithSanta));

        foreach (var other in Six.Where(p => p != santa && p != "Lydia"))
            Assert.DoesNotContain("shoes", JsonSerializer.Serialize(await game.PayloadAsync<SantaPayload>(other)));
    }

    [Fact]
    public async Task Messages_from_an_older_draw_are_not_shown_after_drawing_again()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);
        await game.ActAsync("Ruth", "message", new { to = "person", text = "Hello from the old draw" });

        await game.ActAsync("Amos", "redraw");

        foreach (var p in Six)
            Assert.DoesNotContain("old draw", JsonSerializer.Serialize(await game.PayloadAsync<SantaPayload>(p)));
    }

    [Theory]
    [InlineData("nobody", "Hi")]
    [InlineData("person", "")]
    public async Task A_message_needs_a_known_receiver_and_some_text(string to, string text)
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);

        var error = await GameHarness.RejectedAsync(() => game.ActAsync("Ruth", "message", new { to, text }));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    [Fact]
    public async Task Messages_wait_for_the_draw()
    {
        using var game = NewGame();
        await game.StartAsync();

        await GameHarness.RejectedAsync(() => game.ActAsync("Ruth", "message", new { to = "person", text = "Hi" }));
    }

    // ---- the next game in the same room ----

    [Fact]
    public async Task A_new_game_keeps_the_exclusions_and_gives_nobody_the_same_person_as_last_time()
    {
        for (var seed = 1; seed <= 10; seed++)
        {
            using var game = NewGame(random: new SeededRandom(seed));
            await game.StartAsync();
            await game.ActAsync("Amos", "exclude", new { a = "Amos", b = "Lydia" });
            await game.ActAsync("Amos", "draw");
            var first = await CardsAsync(game, Six);
            Assert.Null((await game.PayloadAsync<SantaPayload>("Amos")).MyRepeatsFromLastGame);
            await game.ActAsync("Amos", "reveal");

            var next = Payload(await game.NewRoundAsync());
            Assert.Equal(SecretSantaEngine.Gathering, next.Phase);
            Assert.Equal([new SantaExclusion("Amos", "Lydia")], next.MyExclusions!);

            var drawn = Payload(await game.ActAsync("Amos", "draw"));
            var second = await CardsAsync(game, Six);
            AssertOneCircleWithNoMutualPairs(Six, second);
            Assert.All(Six, p => Assert.NotEqual(first[p], second[p]));
            Assert.Equal(0, drawn.MyRepeatsFromLastGame);
        }
    }

    [Fact]
    public void Avoiding_last_time_is_a_preference_the_search_can_report_as_impossible()
    {
        // Three people have only two circles, one each way round; ruling out every pair of both leaves none, and
        // the draw then falls back to a circle without that preference.
        string[] three = ["Amos", "Lydia", "James"];
        var both = SecretSantaEngine.PairsOf(["Amos", "Lydia", "James"]).Concat(SecretSantaEngine.PairsOf(["Amos", "James", "Lydia"])).ToHashSet();

        Assert.Null(SecretSantaEngine.FindCircle(three, [], both, new SeededRandom()));
        Assert.NotNull(SecretSantaEngine.FindCircle(three, [], new HashSet<SantaPair>(), new SeededRandom()));
    }

    // ---- host peek ----

    [Fact]
    public async Task With_host_peek_on_the_host_sees_every_match_and_everyone_is_told()
    {
        using var game = NewGame(new { hostSeesAll = true });
        await StartAndDrawAsync(game);
        var cards = await CardsAsync(game, Six);

        var host = await game.PayloadAsync<SantaPayload>("Amos");
        Assert.All(host.MyPeek!, pair => Assert.Equal(cards[pair.Giver], pair.Receiver));
        Assert.Null(host.Pairs);

        var player = await game.PayloadAsync<SantaPayload>("Ruth");
        Assert.True(player.HostSeesAll);
        Assert.Null(player.MyPeek);
        Assert.Null(player.Pairs);
    }

    [Fact]
    public async Task Without_host_peek_the_host_sees_only_their_own_card()
    {
        using var game = NewGame();
        await StartAndDrawAsync(game);

        var host = await game.PayloadAsync<SantaPayload>("Amos");
        Assert.False(host.HostSeesAll);
        Assert.Null(host.MyPeek);
        Assert.Null(host.Pairs);
    }

    // ---- setup ----

    [Theory]
    [InlineData("long-note")]
    [InlineData("number-note")]
    [InlineData("long-budget")]
    [InlineData("bad-date")]
    [InlineData("not-a-date")]
    public async Task A_bad_setup_is_refused(string kind)
    {
        object setup = kind switch
        {
            "long-note" => new { note = new string('x', SecretSantaEngine.MaxNoteLength + 1) },
            "number-note" => new { note = 5 },
            "long-budget" => new { budget = new string('x', SecretSantaEngine.MaxBudgetLength + 1) },
            "bad-date" => new { exchangeDate = "2026-02-30" },
            _ => new { exchangeDate = "Sunday" },
        };

        var error = await GameHarness.RejectedAsync(() => Task.Run(() => NewGame(setup).Dispose()));

        Assert.Equal(RuleViolation.InvalidInput, error.Violation);
    }

    [Fact]
    public async Task Every_setup_field_is_optional()
    {
        using var game = NewGame(new { });

        var view = Payload(await game.StartAsync());

        Assert.Equal("", view.Note);
        Assert.Equal("", view.Budget);
        Assert.Equal("", view.ExchangeDate);
        Assert.False(view.HostSeesAll);
    }
}
