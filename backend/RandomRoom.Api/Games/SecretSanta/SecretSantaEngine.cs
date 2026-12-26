using System.Globalization;
using System.Text.Json;
using RandomRoom.Api.Games.Shared;
using RandomRoom.Api.Services;

namespace RandomRoom.Api.Games.SecretSanta;

/// <summary>
/// The host's setup. Every field is optional, and a field missing from an older setup reads as empty or off.
/// HostSeesAll lets the host see every match before the reveal; everyone is told when it is on.
/// </summary>
public sealed class SantaSetup
{
    public string Note { get; init; } = "";
    public string Budget { get; init; } = "";
    /// <summary>The day gifts are swapped, as yyyy-MM-dd, or empty.</summary>
    public string ExchangeDate { get; init; } = "";
    public bool HostSeesAll { get; init; }
}

/// <summary>Two people who must not give to each other, in either direction (a couple, siblings). Stored in name order.</summary>
public sealed record SantaExclusion(string A, string B)
{
    public static SantaExclusion Of(string x, string y) => string.CompareOrdinal(x, y) <= 0 ? new(x, y) : new(y, x);

    public bool Covers(string giver, string receiver) => (A == giver && B == receiver) || (A == receiver && B == giver);
}

/// <summary>One message between a Santa and their person. The Santa's name is never sent to the person.</summary>
public sealed record SantaMessage(int Draw, string Giver, string Receiver, bool FromGiver, string Text);

public sealed class SantaData
{
    /// <summary>The gift circle, drawn on the server: Circle[i] gives to Circle[i + 1], and the last gives to the first.</summary>
    public List<string> Circle { get; set; } = [];

    /// <summary>Who has opened their own card. Names only, never what was on the card.</summary>
    public List<string> Looked { get; set; } = [];

    /// <summary>How many times names have been drawn this game, so players can tell a fresh draw from the old one.</summary>
    public int Draw { get; set; }

    public List<SantaExclusion> Exclusions { get; set; } = [];

    /// <summary>Each player's gift ideas, in their own words. Only they and their Santa see them.</summary>
    public Dictionary<string, string> Wishes { get; set; } = [];

    public List<SantaMessage> Messages { get; set; } = [];

    /// <summary>The last game's circle in this room, which a new draw tries not to repeat. Empty for a room's first game.</summary>
    public List<string> LastCircle { get; set; } = [];

    /// <summary>How many givers in the current draw have the same person as in the last game.</summary>
    public int RepeatsFromLastGame { get; set; }
}

/// <summary>One giver and the person they give to.</summary>
public sealed record SantaPair(string Giver, string Receiver);

/// <summary>One line of a Santa chat as one viewer sees it: who wrote it is only "me" or "them".</summary>
public sealed record SantaChatLine(bool FromMe, string Text);

public sealed record SantaPreview(string Rule);

/// <summary>
/// What one person may see. Every field that differs between viewers starts with "My": the card, the person's wishes
/// and the two chats are the viewer's own, MyExclusions and MyRepeatsFromLastGame go to the host only, and MyPeek is
/// every match for the host before the reveal, only when the setup allows it (which everyone sees from HostSeesAll).
/// Pairs goes to everyone after the reveal.
/// </summary>
public sealed record SantaPayload(
    string Phase,
    string Note,
    string Budget,
    string ExchangeDate,
    bool HostSeesAll,
    int Draw,
    int CircleSize,
    bool MyInCircle,
    string? MyRecipient,
    string MyRecipientWishes,
    string MyWishes,
    bool MyCardOpened,
    IReadOnlyList<string> NotLookedYet,
    IReadOnlyList<string> WithWishes,
    IReadOnlyList<SantaChatLine> MyChatWithPerson,
    IReadOnlyList<SantaChatLine> MyChatWithSanta,
    IReadOnlyList<SantaExclusion>? MyExclusions,
    int? MyRepeatsFromLastGame,
    IReadOnlyList<SantaPair>? MyPeek,
    IReadOnlyList<SantaPair>? Pairs);

/// <summary>
/// Secret Santa. When the host starts, players write wish lists while the host sets who must not draw whom. Then the
/// host draws: the server puts everyone who plays into one circle, and each person gives to the next. A circle of three
/// or more means nobody draws themselves and no two people draw each other: if X gives to Y, Y gives to someone else.
/// The draw also respects every exclusion, and avoids the room's last game's pairs where it can. Each player sees only
/// their own person and that person's wish list, and can message them without giving their name away.
/// Actions: wish (a player's gift ideas), exclude and include (host, before the draw), draw (host), look (a player
/// opens their card), message (a player to their person or their Santa), redraw (host, before the reveal),
/// reveal (host: shows everyone the circle and ends the game).
/// </summary>
public sealed class SecretSantaEngine(GameStore store, IRandomChoiceSource random) : IGameEngine
{
    public const string Key = "secret-santa";

    public const string Gathering = "gathering";
    public const string Drawn = "drawn";

    public const int MaxNoteLength = 120;
    public const int MaxBudgetLength = 40;
    public const int MaxWishLength = 300;
    public const int MaxMessageLength = 200;
    public const int MaxMessagesPerChat = 30;
    public const int MaxExclusions = 20;

    /// <summary>How many steps the circle search may take before it gives up, so a draw always answers quickly.</summary>
    private const int SearchBudget = 200_000;

    private static readonly IReadOnlySet<SantaPair> NoPairs = new HashSet<SantaPair>();

    private static readonly PhaseGuard Guard = new(
        (Phases.Lobby, Gathering),
        (Gathering, Drawn),
        (Drawn, Phases.Complete));

    public string GameType => Key;

    /// <summary>Two people could only give to each other, which is the one thing the rules forbid.</summary>
    public int MinPlayers => 3;

    public IReadOnlySet<string> RefereeActions { get; } = new HashSet<string> { "exclude", "include", "draw", "redraw", "reveal" };

    public Task ConfigureSessionAsync(Guid roomId, Guid sessionId, JsonElement setup, CancellationToken ct)
    {
        var date = SetupJson.OptionalText(setup, "exchangeDate", 10, "The exchange date");
        if (date.Length > 0 && !DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            throw new RoomRuleException(RuleViolation.InvalidInput, "The exchange date must be a real date, like 2026-12-31.");

        store.AddSetup(roomId, sessionId, new SantaSetup
        {
            Note = SetupJson.OptionalText(setup, "note", MaxNoteLength, "The note"),
            Budget = SetupJson.OptionalText(setup, "budget", MaxBudgetLength, "The budget"),
            ExchangeDate = date,
            HostSeesAll = SetupJson.Flag(setup, "hostSeesAll", false),
        });
        return Task.CompletedTask;
    }

    /// <summary>A new game in the same room keeps the last game's exclusions, and remembers its circle so as not to repeat it.</summary>
    public async Task OnSessionCreatedAsync(Guid roomId, Guid sessionId, CancellationToken ct)
    {
        var data = new SantaData();
        var previous = await store.PreviousSessionOfSameGameAsync(roomId, sessionId, ct);
        if (previous is not null && await store.PeekStateAsync<SantaData>(previous.Value, ct) is { } last)
        {
            data.Exclusions = last.Exclusions;
            data.LastCircle = last.Circle;
        }
        store.AddState(sessionId, Phases.Lobby, data);
    }

    public async Task OnSessionStartedAsync(Guid roomId, Guid sessionId, CancellationToken ct)
    {
        var players = await store.PlayerNamesAsync(roomId, ct);
        await store.InSessionAsync<SantaData>(sessionId, async state =>
        {
            // Exclusions carried over from the last game only count for people who still play.
            state.Data.Exclusions = state.Data.Exclusions.Where(e => players.Contains(e.A) && players.Contains(e.B)).ToList();
            state.Phase = Guard.Move(state.Phase, Gathering);
            state.Round = 1;
            await store.SaveStateAsync(state, ct);
        }, ct);
    }

    public async Task HandleActionAsync(Guid roomId, Guid sessionId, string actor, string action, JsonElement? payload, CancellationToken ct)
    {
        if (action is not ("wish" or "exclude" or "include" or "draw" or "look" or "message" or "redraw" or "reveal"))
            throw new RoomRuleException(RuleViolation.InvalidInput, $"Secret Santa has no '{action}' action.");

        var host = await store.HostOfAsync(roomId, ct);
        var players = await store.PlayerNamesAsync(roomId, ct);
        var body = payload ?? default;
        await store.InSessionAsync<SantaData>(sessionId, async state =>
        {
            var data = state.Data;
            switch (action)
            {
                case "wish":
                    if (state.Phase is not (Gathering or Drawn))
                        throw new RoomRuleException(RuleViolation.Conflict, "Wish lists are closed.");
                    RequirePlayer(actor, players);
                    var wish = SetupJson.OptionalText(body, "text", MaxWishLength, "Your wish list");
                    if (wish.Length == 0) data.Wishes.Remove(actor);
                    else data.Wishes[actor] = wish;
                    break;

                case "exclude":
                case "include":
                    RequireHost(actor, host);
                    PhaseGuard.Require(state.Phase, Gathering, "Exclusions can only change before names are drawn.");
                    var pair = PairFrom(body, players);
                    if (action == "include")
                    {
                        data.Exclusions.Remove(pair);
                        break;
                    }
                    if (data.Exclusions.Contains(pair))
                        throw new RoomRuleException(RuleViolation.Conflict, $"{pair.A} and {pair.B} are already kept apart.");
                    if (data.Exclusions.Count >= MaxExclusions)
                        throw new RoomRuleException(RuleViolation.InvalidInput, $"A game can have at most {MaxExclusions} exclusions.");
                    var tried = data.Exclusions.Append(pair).ToList();
                    if (FindCircle(players, tried, NoPairs, random) is null)
                        throw new RoomRuleException(RuleViolation.Conflict, $"Keeping {pair.A} and {pair.B} apart would leave no way to draw one circle. Remove another exclusion first.");
                    data.Exclusions = tried;
                    break;

                case "draw":
                    RequireHost(actor, host);
                    PhaseGuard.Require(state.Phase, Gathering, "Names have already been drawn.");
                    DrawCircle(data, players);
                    state.Phase = Guard.Move(state.Phase, Drawn);
                    break;

                case "redraw":
                    RequireHost(actor, host);
                    PhaseGuard.Require(state.Phase, Drawn, "Names can only be drawn again before the reveal.");
                    DrawCircle(data, players);
                    break;

                case "look":
                    PhaseGuard.Require(state.Phase, Drawn, "There is no card to open right now.");
                    if (!data.Circle.Contains(actor))
                        throw new RoomRuleException(RuleViolation.Forbidden, "You are not in this draw, so you have no card to open.");
                    if (!data.Looked.Contains(actor)) data.Looked.Add(actor);
                    break;

                case "message":
                    PhaseGuard.Require(state.Phase, Drawn, "Messages open once names are drawn.");
                    AddMessage(data, actor, body);
                    break;

                case "reveal":
                    RequireHost(actor, host);
                    state.Phase = Guard.Move(state.Phase, Phases.Complete);
                    break;
            }
            await store.SaveStateAsync(state, ct);
        }, ct);
    }

    private void DrawCircle(SantaData data, IReadOnlyList<string> players)
    {
        if (players.Count < MinPlayers)
            throw new RoomRuleException(RuleViolation.Conflict, $"Secret Santa needs at least {MinPlayers} players, so nobody ends up giving to the person who gives to them.");

        var avoid = PairsOf(data.LastCircle).ToHashSet();
        var circle = FindCircle(players, data.Exclusions, avoid, random)
            ?? FindCircle(players, data.Exclusions, NoPairs, random)
            ?? throw new RoomRuleException(RuleViolation.Conflict, "These exclusions leave no way to draw one circle. Remove one and draw again.");

        data.Circle = circle;
        data.Looked = [];
        data.Draw++;
        data.RepeatsFromLastGame = PairsOf(circle).Count(avoid.Contains);
    }

    /// <summary>
    /// A random single circle through every player that breaks no exclusion and repeats no pair in
    /// <paramref name="avoid"/>. A cycle of three or more never has a self-gift or a mutual pair. Null when none exists
    /// (or none was found within the search budget). Backtracking over at most twelve people, in random order.
    /// </summary>
    public static List<string>? FindCircle(IReadOnlyList<string> players, IReadOnlyCollection<SantaExclusion> exclusions, IReadOnlySet<SantaPair> avoid, IRandomChoiceSource random)
    {
        if (players.Count < 3) return null;
        bool Allowed(string giver, string receiver) =>
            giver != receiver && !exclusions.Any(e => e.Covers(giver, receiver)) && !avoid.Contains(new SantaPair(giver, receiver));

        var order = random.Shuffle(players);
        var path = new List<string> { order[0] };
        var used = new HashSet<string> { order[0] };
        var steps = 0;

        bool Extend()
        {
            if (++steps > SearchBudget) return false;
            if (path.Count == order.Count) return Allowed(path[^1], path[0]);
            foreach (var next in random.Shuffle(order.Where(p => !used.Contains(p) && Allowed(path[^1], p))))
            {
                path.Add(next);
                used.Add(next);
                if (Extend()) return true;
                path.RemoveAt(path.Count - 1);
                used.Remove(next);
            }
            return false;
        }

        return Extend() ? path : null;
    }

    private static void AddMessage(SantaData data, string actor, JsonElement body)
    {
        var to = SetupJson.OptionalText(body, "to", 10, "Who the message is for");
        var text = AnswerJson.RequiredText(body, "text", MaxMessageLength);
        var mine = data.Circle.IndexOf(actor);
        if (mine < 0)
            throw new RoomRuleException(RuleViolation.Forbidden, "You are not in this draw, so you have nobody to message.");

        var count = data.Circle.Count;
        var (giver, receiver, fromGiver) = to switch
        {
            "person" => (actor, data.Circle[(mine + 1) % count], true),
            "santa" => (data.Circle[(mine - 1 + count) % count], actor, false),
            _ => throw new RoomRuleException(RuleViolation.InvalidInput, "A message goes to your 'person' or your 'santa'."),
        };
        if (data.Messages.Count(m => m.Draw == data.Draw && m.Giver == giver) >= MaxMessagesPerChat)
            throw new RoomRuleException(RuleViolation.Conflict, $"This chat is full ({MaxMessagesPerChat} messages).");
        data.Messages.Add(new SantaMessage(data.Draw, giver, receiver, fromGiver, text));
    }

    private static SantaExclusion PairFrom(JsonElement body, IReadOnlyList<string> players)
    {
        var a = SetupJson.RequiredText(body, "a", 40, "The first name");
        var b = SetupJson.RequiredText(body, "b", 40, "The second name");
        if (a == b)
            throw new RoomRuleException(RuleViolation.InvalidInput, "Pick two different people.");
        foreach (var name in new[] { a, b })
            if (!players.Contains(name))
                throw new RoomRuleException(RuleViolation.InvalidInput, $"{name} is not playing this game.");
        return SantaExclusion.Of(a, b);
    }

    public static IReadOnlyList<SantaPair> PairsOf(IReadOnlyList<string> circle) =>
        circle.Select((giver, i) => new SantaPair(giver, circle[(i + 1) % circle.Count])).ToList();

    private static void RequireHost(string actor, string host)
    {
        if (actor != host)
            throw new RoomRuleException(RuleViolation.Forbidden, "Only the host can do that.");
    }

    private static void RequirePlayer(string actor, IReadOnlyList<string> players)
    {
        if (!players.Contains(actor))
            throw new RoomRuleException(RuleViolation.Forbidden, "Only players in this game can do that.");
    }

    public async Task<bool> IsSessionCompleteAsync(Guid sessionId, CancellationToken ct) =>
        (await store.LoadStateAsync<SantaData>(sessionId, ct)).Phase == Phases.Complete;

    public Task<object> GetPayloadAsync(Guid roomId, Guid sessionId, CancellationToken ct) => BuildPayloadAsync(roomId, sessionId, null, ct);

    public Task<object> GetPayloadForAsync(Guid roomId, Guid sessionId, string viewer, CancellationToken ct) =>
        BuildPayloadAsync(roomId, sessionId, viewer, ct);

    private async Task<object> BuildPayloadAsync(Guid roomId, Guid sessionId, string? viewer, CancellationToken ct)
    {
        var state = await store.LoadStateAsync<SantaData>(sessionId, ct);
        var setup = await store.GetSetupAsync<SantaSetup>(sessionId, ct);
        var host = await store.HostOfAsync(roomId, ct);
        var data = state.Data;
        var circle = data.Circle;
        var drawn = circle.Count > 0;
        var isHost = viewer is not null && viewer == host;
        var revealed = drawn && state.Phase == Phases.Complete;
        var peek = drawn && !revealed && isHost && setup.HostSeesAll;

        var mine = viewer is null ? -1 : circle.IndexOf(viewer);
        string? recipient = mine < 0 ? null : circle[(mine + 1) % circle.Count];

        IReadOnlyList<SantaChatLine> Chat(Func<SantaMessage, bool> inChat, bool viewerIsGiver) =>
            data.Messages.Where(m => m.Draw == data.Draw && inChat(m)).Select(m => new SantaChatLine(m.FromGiver == viewerIsGiver, m.Text)).ToList();

        return new SantaPayload(
            state.Phase,
            setup.Note,
            setup.Budget,
            setup.ExchangeDate,
            setup.HostSeesAll,
            data.Draw,
            circle.Count,
            mine >= 0,
            recipient,
            recipient is null ? "" : data.Wishes.GetValueOrDefault(recipient, ""),
            viewer is null ? "" : data.Wishes.GetValueOrDefault(viewer, ""),
            viewer is not null && data.Looked.Contains(viewer),
            circle.Where(p => !data.Looked.Contains(p)).ToList(),
            data.Wishes.Keys.Order(StringComparer.Ordinal).ToList(),
            mine < 0 ? [] : Chat(m => m.Giver == viewer, viewerIsGiver: true),
            mine < 0 ? [] : Chat(m => m.Receiver == viewer, viewerIsGiver: false),
            isHost ? data.Exclusions : null,
            isHost && drawn && data.LastCircle.Count > 0 ? data.RepeatsFromLastGame : null,
            peek ? PairsOf(circle) : null,
            revealed ? PairsOf(circle) : null);
    }

    public Task<object> GetRoomPreviewAsync(Guid roomId, Guid sessionId, CancellationToken ct) =>
        Task.FromResult<object>(new SantaPreview("Draw names in secret. You give a gift to one person, and they give to someone else."));
}
