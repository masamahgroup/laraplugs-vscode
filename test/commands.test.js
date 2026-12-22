"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");

const commands = require("../commands");
const { makeProject } = require("../test-support/make-project");

const USERS = "app-modules/UsersModule";

const COUNTRIES = "app-modules/CountriesModule";

const TESTS_OF_USERS = `${USERS}/Sources/Users/Tests`;

const TESTS_OF_AUTH = `${USERS}/Sources/Auth/Tests`;

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    "mago.toml": "",
    "project-without-mago/artisan": "",
    "project-without-mago/app/Models/User.php": "",
    "app/Models/User.php": "",
    "app/Models/Post.php": "",
    "resources/views/components/alert.blade.php": "",
    "tests/Unit/UserTest.php": "",
    "tests/Feature/Models/UserTest.php": "",
    "tests/Feature/AlertBladeComponentTest.php": "",
    "tests/Feature/ShowUsersComponentTest.php": "",
    [`${USERS}/Sources/Users/Livewire/Components/ShowUsersComponent.php`]: "",
    [`${USERS}/Sources/Users/resources/views/components/show-users-component.blade.php`]: "",
    [`${USERS}/Sources/Users/resources/views/components/includes/filters.blade.php`]: "",
    [`${TESTS_OF_USERS}/ShowUsersComponentTest.php`]: "",
    [`${USERS}/Services/Auth/LoginAttemptService.php`]: "",
    [`${USERS}/DataTransferObjects/Auth/LoginAttemptDto.php`]: "",
    [`${USERS}/Actions/LoginAttemptServiceAction.php`]: "",
    [`${TESTS_OF_AUTH}/LoginAttemptServiceTest.php`]: "",
    [`${TESTS_OF_USERS}/Actions/LoginAttemptServiceActionTest.php`]: "",
    [`${COUNTRIES}/Sources/Countries/Tests/ShowUsersComponentTest.php`]: "",
    [`${COUNTRIES}/Sources/Countries/Tests/LoginAttemptServiceTest.php`]: "",
};

const ARTISAN_LIST = {
    application: { name: "Laravel Framework" },
    commands: [
        { name: "_complete", description: "Internal command", usage: ["_complete [-s|--shell SHELL]"], hidden: true },
        { name: "make:module", description: "Create a module", usage: ["make:module [--] <name>"], hidden: false },
        { name: "migrate", description: "Run the migrations", usage: ["migrate [--force]", "m"], hidden: false },
    ],
    namespaces: [],
};

let projectFolder = "";

function testsOf(relativePath) {
    const filePath = path.join(projectFolder, relativePath);
    const testFiles = commands.findTestFilesOf(projectFolder, filePath);

    return testFiles.map((testFile) => path.relative(projectFolder, testFile).split(path.sep).join("/"));
}

function runsOfMagoOn(folder, relativePath) {
    const filePath = path.join(folder, relativePath);
    const runs = commands.makeRunsOfMago(folder, filePath);

    return runs.map((run) => `${run.name}: ${run.command} ${run.values.join(" ")}`);
}

before(() => {
    projectFolder = makeProject("laraplugs-commands-", FILES_OF_THE_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
});

test("reads the commands from the list of Artisan, with the first way to use each, without the hidden ones", () => {
    const output = JSON.stringify(ARTISAN_LIST);
    const found = commands.findArtisanCommandsIn(output);

    const expected = [
        { name: "make:module", description: "Create a module", usage: "make:module [--] <name>" },
        { name: "migrate", description: "Run the migrations", usage: "migrate [--force]" },
    ];

    assert.deepEqual(found, expected);
});

test("reads no commands from an answer that is not the list of Artisan", () => {
    const answers = ["", "Could not open input file: artisan", '{"application":{}}', '{"commands":"none"}', "null"];

    for (const answer of answers) {
        const found = commands.findArtisanCommandsIn(answer);

        assert.equal(found, null, answer);
    }
});

test("takes a test file for its own test", () => {
    const found = testsOf(`${TESTS_OF_USERS}/ShowUsersComponentTest.php`);

    assert.deepEqual(found, [`${TESTS_OF_USERS}/ShowUsersComponentTest.php`]);
});

test("finds the tests named after a class, in its module and in the tests of the project, however deep", () => {
    const testsOfTheComponent = testsOf(`${USERS}/Sources/Users/Livewire/Components/ShowUsersComponent.php`);
    const testsOfTheModel = testsOf("app/Models/User.php");
    const testsOfTheAction = testsOf(`${USERS}/Actions/LoginAttemptServiceAction.php`);
    const testsOfTheService = testsOf(`${USERS}/Services/Auth/LoginAttemptService.php`);

    assert.deepEqual(testsOfTheComponent, [
        `${TESTS_OF_USERS}/ShowUsersComponentTest.php`,
        "tests/Feature/ShowUsersComponentTest.php",
    ]);

    assert.deepEqual(testsOfTheModel, ["tests/Feature/Models/UserTest.php", "tests/Unit/UserTest.php"]);
    assert.deepEqual(testsOfTheAction, [`${TESTS_OF_USERS}/Actions/LoginAttemptServiceActionTest.php`]);
    assert.deepEqual(testsOfTheService, [`${TESTS_OF_AUTH}/LoginAttemptServiceTest.php`]);
});

test("finds the tests of a view by the name of its class, and of a Blade component", () => {
    const testsOfTheView = testsOf(`${USERS}/Sources/Users/resources/views/components/show-users-component.blade.php`);
    const testsOfTheBladeComponent = testsOf("resources/views/components/alert.blade.php");

    assert.deepEqual(testsOfTheView, [
        `${TESTS_OF_USERS}/ShowUsersComponentTest.php`,
        "tests/Feature/ShowUsersComponentTest.php",
    ]);

    assert.deepEqual(testsOfTheBladeComponent, ["tests/Feature/AlertBladeComponentTest.php"]);
});

test("finds the tests of the use case for a file of it that has no test of its own name", () => {
    const found = testsOf(`${USERS}/DataTransferObjects/Auth/LoginAttemptDto.php`);

    const expected = [
        `${TESTS_OF_AUTH}/LoginAttemptServiceTest.php`,
        `${TESTS_OF_USERS}/Actions/LoginAttemptServiceActionTest.php`,
    ];

    assert.deepEqual(found, expected);
});

test("finds no test for a file that has none", () => {
    const filesWithoutATest = [
        "app/Models/Post.php",
        `${USERS}/Sources/Users/resources/views/components/includes/filters.blade.php`,
    ];

    for (const fileWithoutATest of filesWithoutATest) {
        const found = testsOf(fileWithoutATest);

        assert.deepEqual(found, [], fileWithoutATest);
    }
});

test("runs the tests through Artisan, by their paths inside the project", () => {
    const testFiles = [
        path.join(projectFolder, TESTS_OF_USERS, "ShowUsersComponentTest.php"),
        path.join(projectFolder, "tests", "Unit", "UserTest.php"),
    ];

    const run = commands.makeRunOfTests(projectFolder, testFiles);

    const places = [`${TESTS_OF_USERS}/ShowUsersComponentTest.php`, "tests/Unit/UserTest.php"];
    const expected = { name: "Tests", command: "php", values: ["artisan", "test", "--compact", ...places] };

    assert.deepEqual(run, expected);
});

test("runs an Artisan command with what was typed after it, and alone when nothing was typed", () => {
    const withTheRest = commands.makeRunOfArtisan("make:module", "  Blog --force ");
    const alone = commands.makeRunOfArtisan("migrate:status", " ");

    assert.deepEqual(withTheRest, { name: "artisan make:module", commandLine: "php artisan make:module Blog --force" });
    assert.deepEqual(alone, { name: "artisan migrate:status", commandLine: "php artisan migrate:status" });
});

test("runs the formatter, the linter and the analyzer of Mago on a PHP file, in that order", () => {
    const found = runsOfMagoOn(projectFolder, "app/Models/User.php");

    const expected = [
        "Mago fmt: mago fmt app/Models/User.php",
        "Mago lint: mago lint app/Models/User.php",
        "Mago analyze: mago analyze app/Models/User.php",
    ];

    assert.deepEqual(found, expected);
});

test("runs Mago on no Blade file, on no file that is not PHP, and in no project without its settings", () => {
    const projectWithoutMago = path.join(projectFolder, "project-without-mago");
    const onABladeFile = runsOfMagoOn(projectFolder, "resources/views/components/alert.blade.php");
    const onASettingsFile = runsOfMagoOn(projectFolder, "mago.toml");
    const withoutSettings = runsOfMagoOn(projectWithoutMago, "app/Models/User.php");

    assert.deepEqual(onABladeFile, []);
    assert.deepEqual(onASettingsFile, []);
    assert.deepEqual(withoutSettings, []);
});
