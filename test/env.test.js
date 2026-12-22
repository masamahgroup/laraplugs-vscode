"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");

const env = require("../env");

function keysWithTheirLinesOf(lines) {
    const text = lines.join("\n");
    const foundKeys = env.findKeysIn(text);

    return foundKeys.map((found) => `${found.key}:${found.line}`);
}

test("reads the keys of an env file with the lines they stand on", () => {
    const keys = keysWithTheirLinesOf([
        "APP_NAME=LaraPlugs",
        "",
        "  APP_ENV=local",
        "export QUEUE_CONNECTION=sync",
        "_PRIVATE1=",
        "# DB_HOST=127.0.0.1",
        "#MAIL_HOST=",
        "http_proxy=",
    ]);

    assert.deepEqual(keys, [
        "APP_NAME:0",
        "APP_ENV:2",
        "QUEUE_CONNECTION:3",
        "_PRIVATE1:4",
        "DB_HOST:5",
        "MAIL_HOST:6",
        "http_proxy:7",
    ]);
});

test("reads the keys of a file with Windows line endings", () => {
    const text = 'APP_NAME="Lara Plugs"\r\nAPP_ENV=local\r\n';
    const foundKeys = env.findKeysIn(text);
    const keys = foundKeys.map((found) => `${found.key}:${found.line}`);

    assert.deepEqual(keys, ["APP_NAME:0", "APP_ENV:1"]);
});

test("tells a key that is set from one that is commented out", () => {
    const text = ["DB_CONNECTION=pgsql", "# DB_CONNECTION=sqlite", "#DB_HOST=127.0.0.1"].join("\n");
    const foundKeys = env.findKeysIn(text);
    const keys = foundKeys.map((found) => `${found.key} ${found.isSet}`);

    assert.deepEqual(keys, ["DB_CONNECTION true", "DB_CONNECTION false", "DB_HOST false"]);
});

test("takes no other line for a key", () => {
    const keys = keysWithTheirLinesOf([
        "# Note = not a key",
        "# The keys of the mail",
        "A NOTE=1",
        "1ST_KEY=1",
        "APP-NAME=1",
        "just a line",
    ]);

    assert.deepEqual(keys, []);
});

test("takes no line of a value that runs over several lines for a key", () => {
    const keys = keysWithTheirLinesOf([
        'PRIVATE_KEY="-----BEGIN-----',
        "abcDEF123=",
        "INSIDE=1",
        '-----END-----"',
        "APP_NAME=LaraPlugs",
    ]);

    assert.deepEqual(keys, ["PRIVATE_KEY:0", "APP_NAME:4"]);
});

test("ends such a value on the first line with a quote that is not escaped", () => {
    const keys = keysWithTheirLinesOf([
        'CREDENTIALS="{',
        String.raw`  \"type\": \"service_account\",`,
        "TYPE=inside",
        '}"',
        "AFTER_THE_FIRST=1",
        'NOTE="first line',
        'second "and" last line',
        "AFTER_THE_SECOND=1",
    ]);

    assert.deepEqual(keys, ["CREDENTIALS:0", "AFTER_THE_FIRST:4", "NOTE:5", "AFTER_THE_SECOND:7"]);
});

test("reads on after a value that is closed on its own line", () => {
    const keys = keysWithTheirLinesOf([
        'APP_NAME="Lara Plugs"',
        'EMPTY=""',
        String.raw`GREETING="say \"hi\""`,
        String.raw`FOLDER="C:\\files\\"`,
        'OWNER=O"Brien',
        '# OLD_KEY="left open',
        "SCREEN='5\" wide",
        "LAST=1",
    ]);

    assert.deepEqual(keys, [
        "APP_NAME:0",
        "EMPTY:1",
        "GREETING:2",
        "FOLDER:3",
        "OWNER:4",
        "OLD_KEY:5",
        "SCREEN:6",
        "LAST:7",
    ]);
});
