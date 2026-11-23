import { describe, expect, it } from "vitest";
import { parseChannelLink } from "../src/channel-link";

describe("parseChannelLink", () => {
  it.each([
    ["https://www.twitch.tv/Canal_X", "canal_x"],
    ["twitch.tv/canal_x/", "canal_x"],
    ["https://m.twitch.tv/canal_x?foo=1", "canal_x"],
    ["canal_x", "canal_x"],
    ["  @canal_x  ", "canal_x"],
    ["http://twitch.tv/canal_x#topo", "canal_x"],
  ])("aceita %s", (input, login) => {
    expect(parseChannelLink(input)).toBe(login);
  });

  it.each([
    "twitch.tv/videos/123",
    "twitch.tv/directory",
    "https://evil.com/twitch.tv/canal_x",
    "https://twitch.tv.evil.com/canal_x",
    "https://user@evil.com/canal_x",
    "javascript:alert(1)",
    "",
    "   ",
    "a",
    "abc",
    "x".repeat(500),
    "canal x",
    "canal-x",
    "twitch.tv/canal_x/videos",
  ])("recusa %j", (input) => {
    expect(parseChannelLink(input)).toBeNull();
  });
});
