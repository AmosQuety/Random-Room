using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using RandomRoom.Api.Endpoints;
using RandomRoom.Api.Services;

namespace RandomRoom.Tests;

/// <summary>Its own fixture instance, so the 20-per-minute join counter is not shared with the other API tests.</summary>
public sealed class RateLimitTests(ApiTests.Factory factory) : IClassFixture<ApiTests.Factory>
{
    [Fact]
    public async Task Joining_too_often_is_refused_with_a_reason_and_when_to_retry()
    {
        var client = factory.CreateClient();
        HttpResponseMessage? refused = null;

        for (var attempt = 0; attempt < 21 && refused is null; attempt++)
        {
            var response = await client.PostAsJsonAsync("/api/join", new JoinRequest("nowhere", "Nobody", "0000"));
            if (response.StatusCode == HttpStatusCode.TooManyRequests) refused = response;
        }

        Assert.NotNull(refused);
        Assert.True(refused.Headers.RetryAfter?.Delta > TimeSpan.Zero, "Retry-After should say how long to wait");
        var body = await refused.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(429, body.GetProperty("status").GetInt32());
        Assert.Contains("Too many", body.GetProperty("title").GetString());
    }
}

/// <summary>Behind a hosting edge, each visitor named by the configured header has an allowance of their own.</summary>
public sealed class RateLimitBehindAProxyTests(ApiTests.Factory factory) : IClassFixture<ApiTests.Factory>
{
    private const string Header = "CF-Connecting-IP";

    private HttpClient ClientBehindProxy() =>
        factory.WithWebHostBuilder(host => host.UseSetting("RateLimits:ClientAddressHeader", Header)).CreateClient();

    private static async Task<HttpStatusCode> JoinAsync(HttpClient client, string? visitor)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/join")
        {
            Content = JsonContent.Create(new JoinRequest("nowhere", "Nobody", "0000")),
        };
        if (visitor is not null) request.Headers.Add(Header, visitor);
        return (await client.SendAsync(request)).StatusCode;
    }

    private static async Task SpendAllowanceAsync(HttpClient client, string? visitor)
    {
        for (var attempt = 0; attempt < RateLimitOptions.DefaultJoinPerMinute; attempt++)
            Assert.Equal(HttpStatusCode.Unauthorized, await JoinAsync(client, visitor));
    }

    [Fact]
    public async Task One_visitor_using_up_their_attempts_does_not_block_another()
    {
        var client = ClientBehindProxy();

        await SpendAllowanceAsync(client, "203.0.113.1");

        Assert.Equal(HttpStatusCode.TooManyRequests, await JoinAsync(client, "203.0.113.1"));
        Assert.Equal(HttpStatusCode.Unauthorized, await JoinAsync(client, "203.0.113.2"));
    }

    [Theory]
    [InlineData("2001:db8:1:2::1", "2001:db8:1:2:aaaa::9", "2001:db8:1:3::1")]
    [InlineData("::ffff:203.0.113.7", "203.0.113.7", "::ffff:203.0.113.8")]
    public async Task Other_forms_of_the_same_visitor_share_an_allowance(string visitor, string sameVisitor, string neighbour)
    {
        var client = ClientBehindProxy();

        await SpendAllowanceAsync(client, visitor);

        Assert.Equal(HttpStatusCode.TooManyRequests, await JoinAsync(client, sameVisitor));
        Assert.Equal(HttpStatusCode.Unauthorized, await JoinAsync(client, neighbour));
    }

    [Fact]
    public async Task Values_that_are_not_one_address_share_the_connection_allowance()
    {
        var client = ClientBehindProxy();

        await SpendAllowanceAsync(client, visitor: null);

        Assert.Equal(HttpStatusCode.TooManyRequests, await JoinAsync(client, "made-up-visitor"));
        Assert.Equal(HttpStatusCode.TooManyRequests, await JoinAsync(client, "203.0.113.3, 203.0.113.4"));
    }

    [Fact]
    public async Task The_header_is_ignored_unless_it_is_configured()
    {
        var client = factory.CreateClient();

        await SpendAllowanceAsync(client, "203.0.113.5");

        Assert.Equal(HttpStatusCode.TooManyRequests, await JoinAsync(client, "203.0.113.6"));
    }
}
