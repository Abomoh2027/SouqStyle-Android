import fs from "node:fs";
import assert from "node:assert/strict";

const source = fs.readFileSync("www/app.js", "utf8");

assert.match(source, /data-modal-backdrop/);
assert.match(source, /backdrop && origin === backdrop/, "Only a direct backdrop tap may close a dialog");
assert.doesNotMatch(source, /class="modal-backdrop" data-action="close-modal"/, "Dialog backdrop must not be a delegated close action");
assert.match(source, /id="login-form"/);
assert.match(source, /id="signup-form"/);
assert.match(source, /data-form-feedback/, "Auth errors must remain inside the active dialog");
assert.match(source, /name="confirmPassword"/, "Signup must confirm the new password");
assert.match(source, /name="phone".*required/, "Signup must require a contact phone number");
assert.match(source, /password !== confirmPassword/, "Signup must reject mismatched passwords");
assert.match(source, /phoneDigits.length < 8/, "Signup must validate the international phone number");
assert.match(source, /furnishings/);
assert.match(source, /home-kitchen/);
assert.match(source, /function renderAddressBook/);
assert.match(source, /api("\/api\/addresses")/, "Saved addresses must load from the protected API");
assert.match(source, /checkout-saved-address/, "Checkout must allow a saved delivery address");
assert.match(source, /state.addresses = \[\]/, "Saved addresses must be cleared on session changes");

console.log("Authentication dialog and expanded catalog contract checks passed.");
