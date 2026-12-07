import assert from "node:assert/strict";
import test from "node:test";
import {
  validateClaim,
  validateChatTurns,
  validateGroupMessage,
  validateSource,
  validateTopicGroup,
  validateVisitorId,
  validateVoteChoice,
} from "./validation.js";

test("valid claims are trimmed and normalized", () => {
  const result = validateClaim({
    headline: "  Headline  ",
    claim: "  Claim text  ",
    source: { title: " Article ", url: "https://example.com/story" },
  });
  assert.equal(result.headline, "Headline");
  assert.equal(result.claim, "Claim text");
  assert.equal(result.source.title, "Article");
  assert.equal(result.source.url, "https://example.com/story");
});

test("source URLs reject unsupported protocols and embedded credentials", () => {
  assert.throws(
    () => validateSource({ title: "Article", url: "javascript:alert(1)" }),
    /HTTP or HTTPS/,
  );
  assert.throws(
    () => validateSource({ title: "Article", url: "https://person:secret@example.com" }),
    /without credentials/,
  );
});

test("claim length and required fields are validated", () => {
  assert.throws(
    () => validateClaim({
      headline: "Headline",
      claim: "x".repeat(2001),
      source: { title: "Article", url: "https://example.com" },
    }),
    /2000 characters/,
  );
  assert.throws(() => validateClaim({}), /Headline is required/);
});

test("votes and visitor IDs are restricted to expected values", () => {
  assert.equal(validateVoteChoice("real"), "REAL");
  assert.throws(() => validateVoteChoice("maybe"), /Real, Fake, or Unsure/);
  assert.equal(
    validateVisitorId("8cf23940-28d0-44dd-88ea-12a955a85923"),
    "8cf23940-28d0-44dd-88ea-12a955a85923",
  );
  assert.throws(() => validateVisitorId("not-a-token"), /Refresh the page/);
});

test("topic groups require a specific name and messages are bounded", () => {
  assert.equal(
    validateTopicGroup({
      name: " Climate & Environment ",
      description: "A topic",
      displayName: "Reader",
    }).name,
    "Climate & Environment",
  );
  assert.throws(
    () => validateTopicGroup({ name: "AI", displayName: "Reader" }),
    /at least 3 characters/,
  );
  assert.throws(
    () => validateTopicGroup({ name: "General", displayName: "Reader" }),
    /specific subject/,
  );
  assert.throws(() => validateGroupMessage(""), /Message is required/);
  assert.throws(() => validateGroupMessage("x".repeat(1201)), /1200 characters/);
});

test("AI chat accepts bounded alternating conversation turns only", () => {
  assert.deepEqual(validateChatTurns([
    { role: "user", content: "How do I check a claim?" },
    { role: "assistant", content: "Start with the original source." },
    { role: "user", content: "What should I compare?" },
  ]), [
    { role: "user", content: "How do I check a claim?" },
    { role: "assistant", content: "Start with the original source." },
    { role: "user", content: "What should I compare?" },
  ]);
  assert.throws(() => validateChatTurns([{ role: "assistant", content: "Hello" }]), /alternate/);
  assert.throws(() => validateChatTurns([{ role: "user", content: "x".repeat(1201) }]), /1200 characters/);
  assert.throws(() => validateChatTurns(Array.from({ length: 13 }, () => ({
    role: "user",
    content: "Question",
  }))), /between 1 and 12/);
});
