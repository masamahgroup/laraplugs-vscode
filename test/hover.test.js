"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { after, before, test } = require("node:test");

const hover = require("../hover");
const { makeProject } = require("../test-support/make-project");

const PARTS = Array.from({ length: 14 }, (_, number) => `        "part-${number + 1}",`);

const TEN_PARTS = PARTS.slice(0, 10);

const USERS_CONFIG = [
    "<?php",
    "",
    "return [",
    '    "per_page" => 15,',
    "",
    '    "limits" => [',
    '        "per_minute" => 60,',
    "",
    '        "per_day" => 1000,',
    "    ],",
    "",
    '    "name" => env(',
    '        "USERS_NAME",',
    '        "Users",',
    "    ),",
    "",
    '    "parts" => [',
    ...PARTS,
    "    ],",
    "",
    '    "dozen" => [',
    ...TEN_PARTS,
    "    ],",
    "",
    '    "last" => true,',
    '    "driver" => env("USERS_DRIVER", "log"),',
    "];",
];

const USERS_CONFIG_FILE = "app-modules/UsersModule/Config/users-module.php";

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    ".env": "APP_NAME=LaraPlugs\nAPP_KEY=a-secret-value\n",
    "config/mail.php": '<?php\r\n\r\nreturn [\r\n    "host" => "localhost",\r\n];\r\n',
    "routes/web.php": '<?php\n\nRoute::get("/", HomeController::class)->name("home");\n',
    "routes/auth.php": '<?php\n\nRoute::get("/home", HomeController::class)->name("home");\n',
    "resources/views/welcome.blade.php": "",
    "resources/views/components/alert.blade.php": "",
    "app/View/Components/Alert.php": "",
    "app/Livewire/Counter.php": "",
    [USERS_CONFIG_FILE]: USERS_CONFIG.join("\n"),
};

let projectFolder = "";

function placesOf(kind, name) {
    return hover.findPlacesOf(projectFolder, { kind, name });
}

function sourceOf(configKey) {
    const places = placesOf("config", configKey);

    return places[0].source.split("\n");
}

before(() => {
    projectFolder = makeProject("laraplugs-vscode-hover-", FILES_OF_THE_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
});

test("tells the file a name opens", () => {
    assert.deepEqual(placesOf("view", "welcome"), [{ place: "resources/views/welcome.blade.php", source: null }]);
    assert.deepEqual(placesOf("livewire-component", "counter"), [{ place: "app/Livewire/Counter.php", source: null }]);
});

test("tells every file when a name opens several", () => {
    assert.deepEqual(placesOf("blade-component", "alert"), [
        { place: "app/View/Components/Alert.php", source: null },
        { place: "resources/views/components/alert.blade.php", source: null },
    ]);
    assert.deepEqual(placesOf("route", "home"), [
        { place: "routes/auth.php:3", source: null },
        { place: "routes/web.php:3", source: null },
    ]);
});

test("tells the line too, counted from one, for a route, an env key and a config", () => {
    assert.deepEqual(placesOf("env", "APP_NAME"), [{ place: ".env:1", source: null }]);
    assert.deepEqual(placesOf("env", "APP_KEY"), [{ place: ".env:2", source: null }]);
    assert.deepEqual(placesOf("config", "users-module"), [{ place: `${USERS_CONFIG_FILE}:1`, source: null }]);
});

test("shows the line of a config key whose value stands on one line", () => {
    assert.deepEqual(placesOf("config", "users-module.per_page"), [
        { place: `${USERS_CONFIG_FILE}:4`, source: '"per_page" => 15,' },
    ]);
    assert.deepEqual(sourceOf("users-module.limits.per_day"), ['"per_day" => 1000,']);
    assert.deepEqual(sourceOf("users-module.last"), ['"last" => true,']);
    assert.deepEqual(sourceOf("mail.host"), ['"host" => "localhost",']);
});

test("shows the whole value of a config key when it runs over several lines, without its indent", () => {
    assert.deepEqual(sourceOf("users-module.limits"), [
        '"limits" => [',
        '    "per_minute" => 60,',
        "",
        '    "per_day" => 1000,',
        "],",
    ]);
    assert.deepEqual(sourceOf("users-module.name"), ['"name" => env(', '    "USERS_NAME",', '    "Users",', "),"]);
});

test("shows the first twelve lines of a long value, and a sign that there is more", () => {
    const source = sourceOf("users-module.parts");

    assert.equal(source.length, 13);
    assert.equal(source[0], '"parts" => [');
    assert.equal(source[11], '    "part-11",');
    assert.equal(source[12], "…");
});

test("shows a value of twelve lines whole, without the sign", () => {
    const source = sourceOf("users-module.dozen");

    assert.equal(source.length, 12);
    assert.equal(source[11], "],");
});

test("shows no source where a config key is not found, and tells nothing of a name that opens nothing", () => {
    const placeOfTheFile = { place: `${USERS_CONFIG_FILE}:1`, source: null };

    assert.deepEqual(placesOf("config", "users-module.no_such_key"), [placeOfTheFile]);
    assert.deepEqual(placesOf("view", "no-such-view"), []);
    assert.deepEqual(placesOf("env", "NO_SUCH_KEY"), []);
});
