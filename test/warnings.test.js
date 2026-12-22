"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");

const warnings = require("../warnings");
const { makeProject } = require("../test-support/make-project");

const LIVEWIRE_CONFIG = [
    "<?php",
    "",
    "return [",
    "    'component_namespaces' => [",
    "        'pages' => resource_path('views/pages'),",
    "    ],",
    "];",
];

const VIEWS_OF_USERS = "app-modules/UsersModule/Sources/Users/resources/views";

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    "config/livewire.php": LIVEWIRE_CONFIG.join("\n"),
    "resources/views/welcome.blade.php": "",
    "resources/views/components/alert.blade.php": "",
    "resources/views/pages/⚡home.blade.php": "",
    "app/Livewire/Counter.php": "",
    [`${VIEWS_OF_USERS}/pages/users-page.blade.php`]: "",
    "app-modules/UsersModule/Sources/Users/Livewire/Components/UsersListComponent.php": "",
};

const FILE_OF_THE_PROJECT = "resources/views/dashboard.blade.php";

let projectFolder = "";

function warningsIn(relativePath, lines) {
    const filePath = path.join(projectFolder, relativePath);
    const namesWithoutAFile = warnings.findNamesWithoutAFile(projectFolder, filePath, lines);

    return namesWithoutAFile.map((found) => {
        const text = lines[found.line].slice(found.start, found.end);

        return `${found.line}: ${text}: ${found.message}`;
    });
}

function warningsOf(lines) {
    return warningsIn(FILE_OF_THE_PROJECT, lines);
}

before(() => {
    projectFolder = makeProject("laraplugs-warnings-", FILES_OF_THE_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
});

test("warns under a view, a Livewire component and a Blade component that no file stands behind", () => {
    const lines = [
        'return view("missing");',
        "",
        "<livewire:missing-counter />",
        '<x-missing-alert type="error">',
        "@livewire('posts.missing')",
        "@include('partials.missing')",
        '$this->dispatch("saved")->to("users::missing-component");',
    ];

    const expected = [
        '0: missing: No view file was found for "missing".',
        '2: livewire:missing-counter: No Livewire component was found for "missing-counter".',
        '3: x-missing-alert: No Blade component was found for "missing-alert".',
        '4: posts.missing: No Livewire component was found for "posts.missing".',
        '5: partials.missing: No view file was found for "partials.missing".',
        '6: users::missing-component: No Livewire component was found for "users::missing-component".',
    ];

    const found = warningsOf(lines);

    assert.deepEqual(found, expected);
});

test("warns under no name that a file stands behind", () => {
    const lines = [
        'return view("welcome");',
        "<livewire:counter />",
        '<x-alert type="error">',
        'return view("users::users-page");',
        "<livewire:users::users-list-component />",
        "<livewire:pages::home />",
    ];

    const found = warningsOf(lines);

    assert.deepEqual(found, []);
});

test("warns under a name of a sub-module and of a Livewire namespace, and of no other namespace", () => {
    const lines = [
        'return view("users::missing-page");',
        "<livewire:pages::missing />",
        'return view("filament::missing");',
        "<x-mail::missing>",
        "<livewire:pulse::missing />",
    ];

    const expected = [
        '0: users::missing-page: No view file was found for "users::missing-page".',
        '1: livewire:pages::missing: No Livewire component was found for "pages::missing".',
    ];

    const found = warningsOf(lines);

    assert.deepEqual(found, expected);
});

test("warns under each use of a name, on the line of its own too, and once for a tag that closes", () => {
    const lines = [
        "<x-missing-alert><x-missing-alert/></x-missing-alert>",
        "return view(",
        '    "missing",',
        ");",
        "<livewire:missing-counter",
        '    :count="1"',
        "/>",
    ];

    const expected = [
        '0: x-missing-alert: No Blade component was found for "missing-alert".',
        '0: x-missing-alert: No Blade component was found for "missing-alert".',
        '2: missing: No view file was found for "missing".',
        '4: livewire:missing-counter: No Livewire component was found for "missing-counter".',
    ];

    const found = warningsOf(lines);

    assert.deepEqual(found, expected);
});

test("leaves configs, routes, env keys and names that could be anything without a warning", () => {
    const lines = [
        '$name = config("missing.name");',
        'return to_route("missing");',
        '$key = env("MISSING_KEY");',
        '$response->assertSee("users::missing-page");',
    ];

    const found = warningsOf(lines);

    assert.deepEqual(found, []);
});

test("leaves a name that is only a part of the whole name without a warning", () => {
    const lines = [
        'return view("missing." . $name);',
        'return view("missing" . $name);',
        'return view("missing.{$name}");',
        'return view("missing.$name");',
        "return view('missing'.$name);",
        "<x-missing.{{ $name }} />",
        "<livewire:missing.{{ $name }} />",
    ];

    const found = warningsOf(lines);

    assert.deepEqual(found, []);
});

test("leaves a call that asks if the name exists, or that gives the name, without a warning", () => {
    const lines = [
        '@includeIf("missing")',
        'View::exists("missing")',
        'View::exists(view: "missing")',
        'Livewire::component("missing", Counter::class);',
        "Livewire::listen(",
        '    "missing",',
        ");",
        '@includeIf("missing")',
        '@include("missing")',
    ];

    const expected = ['8: missing: No view file was found for "missing".'];
    const found = warningsOf(lines);

    assert.deepEqual(found, expected);
});

test("leaves the tests and what comes from a package without a warning", () => {
    const lines = ['return view("missing");'];

    const filesWithoutWarnings = [
        "tests/Feature/WelcomeTest.php",
        "app-modules/UsersModule/Sources/Users/Tests/UsersPageTest.php",
        "vendor/laravel/framework/src/Illuminate/Mail/Mailable.php",
        "resources/views/vendor/mail/html/button.blade.php",
    ];

    for (const fileWithoutWarnings of filesWithoutWarnings) {
        const found = warningsIn(fileWithoutWarnings, lines);

        assert.deepEqual(found, [], fileWithoutWarnings);
    }
});

test("warns in a project that itself lies in a folder named like the tests", () => {
    const projectInsideTests = path.join(projectFolder, "tests", "project");
    const filePath = path.join(projectInsideTests, FILE_OF_THE_PROJECT);
    const lines = ['return view("missing");'];
    const found = warnings.findNamesWithoutAFile(projectInsideTests, filePath, lines);

    assert.equal(found.length, 1);
});
