using System.Net;
using System.Net.Sockets;

namespace RandomRoom.Api.Services;

/// <summary>Whose allowance a rate-limited request counts against.</summary>
public static class ClientAddress
{
    /// <summary>The leading bytes of an IPv6 address that name the network (/64).</summary>
    private const int Ipv6NetworkBytes = 8;

    /// <summary>
    /// The visitor's address from the header the hosting edge sets, when one is configured and holds a single address;
    /// otherwise the connection's address. Only configure a header that visitors cannot set themselves.
    /// </summary>
    public static string Of(HttpContext http, string? trustedHeader)
    {
        var address = FromHeader(http, trustedHeader) ?? http.Connection.RemoteIpAddress;
        return address is null ? "unknown" : AllowanceKey(address);
    }

    private static IPAddress? FromHeader(HttpContext http, string? header) =>
        !string.IsNullOrEmpty(header) && IPAddress.TryParse(http.Request.Headers[header].ToString(), out var visitor) ? visitor : null;

    // A home or phone is usually given a whole IPv6 /64 and can use any address in it, so the block shares one
    // allowance. IPv4 written in IPv6 form is unwrapped first, or every IPv4 visitor would fall in the same block.
    private static string AllowanceKey(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6) return address.MapToIPv4().ToString();
        if (address.AddressFamily != AddressFamily.InterNetworkV6) return address.ToString();

        var bytes = address.GetAddressBytes();
        Array.Clear(bytes, Ipv6NetworkBytes, bytes.Length - Ipv6NetworkBytes);
        return $"{new IPAddress(bytes)}/64";
    }
}
