"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");

const views = require("../views");
const { makeProject } = require("../test-support/make-project");

const LIVEWIRE_CONFIG = [
    "<?php",
    "",
    "return [",
    "    'component_namespaces' => [",
    "        'layouts' => resource_path('views/components/layouts'),",
    "    ],",
    "];",
];

const VIEWS_OF_USERS = "app-modules/UsersModule/Sources/Users/resources/views";

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    "config/livewire.php": LIVEWIRE_CONFIG.join("\n"),
    "app-modules/UsersModule/Sources/Users/Livewire/Components/UsersListComponent.php": "",
};

let projectFolder = "";

function placesToMake(kind, name) {
    const viewFiles = views.findViewFilesToMake(projectFolder, { kind, name });

    return viewFiles.map((viewFile) => viewFile.place);
}

before(() => {
    projectFolder = makeProject("laraplugs-views-", FILES_OF_THE_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
});

test("offers the one file of a view of the project, in the folders its name gives", () => {
    const viewFiles = views.findViewFilesToMake(projectFolder, { kind: "view", name: "pages.posts.show" });
    const expectedFile = path.join(projectFolder, "resources", "views", "pages", "posts", "show.blade.php");
    const expected = [{ filePath: expectedFile, place: "resources/views/pages/posts/show.blade.php" }];

    assert.deepEqual(viewFiles, expected);
});

test("offers a file in each view folder of the sub-module for a view of a sub-module", () => {
    const places = placesToMake("view", "users::includes.filters");

    const expected = [
        `${VIEWS_OF_USERS}/components/includes/filters.blade.php`,
        `${VIEWS_OF_USERS}/pages/includes/filters.blade.php`,
        `${VIEWS_OF_USERS}/notifications/includes/filters.blade.php`,
        `${VIEWS_OF_USERS}/mails/includes/filters.blade.php`,
    ];

    assert.deepEqual(places, expected);
});

test("offers the one file of a view of a Livewire namespace", () => {
    const places = placesToMake("view", "layouts::print");

    assert.deepEqual(places, ["resources/views/components/layouts/print.blade.php"]);
});

test("offers no file for a name that is not a view", () => {
    const kinds = ["livewire-component", "blade-component", "view-or-livewire-component", "config", "route", "env"];

    for (const kind of kinds) {
        const places = placesToMake(kind, "users::users-list-component");

        assert.deepEqual(places, [], kind);
    }
});
