using System.Text.Json;
using RandomRoom.Api.Games.Shared;
using RandomRoom.Api.Services;

namespace RandomRoom.Api.Games.SecretSanta;

/// <summary>The host's setup: an optional note for everyone, such as the budget or the day gifts are swapped.</summary>
public sealed record SantaSetup(string Note);

public sealed class SantaData
{
    /// <summary>The gift circle, drawn on the server: Circle[i] gives to Circle[i + 1], and the last gives to the first.</summary>
    public List<string> Circle { get; set; } = [];

    /// <summary>Who has opened their own card. Names only, never what was on the card.</summary>
    public List<string> Looked { get; set; } = [];

    /// <summary>How many times names have been drawn this game, so players can tell a fresh draw from the old one.</summary>
    public int Draw { get; set; }
}

/// <summary>One giver and the person they give to. Only ever sent once the host has revealed the whole circle.</summary>
public sealed record SantaPair(string Giver, string Receiver);

public sealed record SantaPreview(string Rule);

/// <summary>
/// What one person may see. MyRecipient is filled only for the viewer's own card, and Pairs only after the reveal, so
/// nobody can read anyone else's name from the payload before then (the host included).
/// </summary>
public sealed record SantaPayload(
    string Phase,
    string Note,
    int Draw,
    int CircleSize,
    bool InCircle,
    string? MyRecipient,
    bool ILooked,
    IReadOnlyList<string> NotLookedYet,
    IReadOnlyList<SantaPair>? Pairs);

/// <summary>
/// Secret Santa. When the host starts, the server shuffles everyone who plays into one circle and each person gives to
/// the next. A circle of three or more means nobody draws themselves and no two people draw each other: if X gives to
/// Y, Y gives to someone else. Each player sees only their own person until the host reveals the whole circle.
/// Actions: look (a player opens their card), redraw (host, before the reveal), reveal (host: shows everyone the
/// circle and ends the game).
/// </summary>
public sealed class SecretSantaEngine(GameStore store, IRandomChoiceSource random) : IGameEngine
{
    public const string Key = "secret-santa";

    public const string Drawn = "drawn";

    public const int MaxNoteLength = 120;

    private static readonly PhaseGuard Guard = new(
        (Phases.Lobby, Drawn),
        (Drawn, Phases.Complete));

    public string GameType => Key;

    /// <summary>Two people could only give to each other, which is the one thing the rules forbid.</summary>
    public int MinPlayers => 3;

    public IReadOnlySet<string> RefereeActions { get; } = new HashSet<string> { "redraw", "reveal" };

    public Task ConfigureSessionAsync(Guid roomId, Guid sessionId, JsonElement setup, CancellationToken ct)
    {
        var note = SetupJson.OptionalText(setup, "note", MaxNoteLength, "The note");
        store.AddSetup(roomId, sessionId, new SantaSetup(note));
        return Task.CompletedTask;
    }

    public Task OnSessionCreatedAsync(Guid roomId, Guid sessionId, CancellationToken ct)
    {
        store.AddState(sessionId, Phases.Lobby, new SantaData());
        return Task.CompletedTask;
    }

    public async Task OnSessionStartedAsync(Guid roomId, Guid sessionId, CancellationToken ct)
    {
        var players = await store.PlayerNamesAsync(roomId, ct);
        await store.InSessionAsync<SantaData>(sessionId, async state =>
        {
            DrawCircle(state.Data, players);
            state.Phase = Guard.Move(state.Phase, Drawn);
            state.Round = 1;
            await store.SaveStateAsync(state, ct);
        }, ct);
    }

    /// <summary>
    /// One shuffled circle. Every cycle of three or more people has no self-gifts and no mutual pairs, and using a
    /// single cycle (rather than several small ones) also means one person's gift leads round the whole group.
    /// </summary>
    private void DrawCircle(SantaData data, IReadOnlyList<string> players)
    {
        if (players.Count < MinPlayers)
            throw new RoomRuleException(RuleViolation.Conflict, $"Secret Santa needs at least {MinPlayers} players, so nobody ends up giving to the person who gives to them.");
        data.Circle = random.Shuffle(players).ToList();
        data.Looked = [];
        data.Draw++;
    }

    public static IReadOnlyList<SantaPair> PairsOf(IReadOnlyList<string> circle) =>
        circle.Select((giver, i) => new SantaPair(giver, circle[(i + 1) % circle.Count])).ToList();

    public async Task HandleActionAsync(Guid roomId, Guid sessionId, string actor, string action, JsonElement? payload, CancellationToken ct)
    {
        if (action is not ("look" or "redraw" or "reveal"))
            throw new RoomRuleException(RuleViolation.InvalidInput, $"Secret Santa has no '{action}' action.");

        var host = await store.HostOfAsync(roomId, ct);
        var players = await store.PlayerNamesAsync(roomId, ct);
        await store.InSessionAsync<SantaData>(sessionId, async state =>
        {
            switch (action)
            {
                case "look":
                    PhaseGuard.Require(state.Phase, Drawn, "There is no card to open right now.");
                    if (!state.Data.Circle.Contains(actor))
                        throw new RoomRuleException(RuleViolation.Forbidden, "You are not in this draw, so you have no card to open.");
                    if (!state.Data.Looked.Contains(actor)) state.Data.Looked.Add(actor);
                    break;
                case "redraw":
                    RequireHost(actor, host);
                    PhaseGuard.Require(state.Phase, Drawn, "Names can only be drawn again before the reveal.");
                    DrawCircle(state.Data, players);
                    break;
                case "reveal":
                    RequireHost(actor, host);
                    state.Phase = Guard.Move(state.Phase, Phases.Complete);
                    break;
            }
            await store.SaveStateAsync(state, ct);
        }, ct);
    }

    private static void RequireHost(string actor, string host)
    {
        if (actor != host)
            throw new RoomRuleException(RuleViolation.Forbidden, "Only the host can do that.");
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
        var circle = state.Data.Circle;
        var revealed = state.Phase == Phases.Complete && circle.Count > 0;

        var mine = viewer is null ? -1 : circle.IndexOf(viewer);
        string? recipient = mine < 0 ? null : circle[(mine + 1) % circle.Count];

        return new SantaPayload(
            state.Phase,
            setup.Note,
            state.Data.Draw,
            circle.Count,
            mine >= 0,
            recipient,
            viewer is not null && state.Data.Looked.Contains(viewer),
            circle.Where(p => !state.Data.Looked.Contains(p)).ToList(),
            revealed ? PairsOf(circle) : null);
    }

    public Task<object> GetRoomPreviewAsync(Guid roomId, Guid sessionId, CancellationToken ct) =>
        Task.FromResult<object>(new SantaPreview("Draw names in secret. You give a gift to one person, and they give to someone else."));
}
