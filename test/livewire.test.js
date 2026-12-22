"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");

const livewire = require("../livewire");
const suggester = require("../suggester");
const { makeProject } = require("../test-support/make-project");

const LIVEWIRE_CONFIG = [
    "<?php",
    "",
    "return [",
    '    "component_namespaces" => [',
    '        "layouts" => resource_path("views/components/layouts"),',
    "    ],",
    "];",
];

const CLASS_WITH_OTHER_METHODS = [
    "<?php",
    "",
    "final class ShowUsersComponent extends Component",
    "{",
    "    public function preview(): string",
    "    {",
    '        return view("own-user::send-code-notification")->render();',
    "    }",
    "",
    "    public function render(): View",
    "    {",
    '        return view("own-user::show-users-component");',
    "    }",
    "",
    "    public function placeholder(): View",
    "    {",
    '        return view("placeholders.spinner");',
    "    }",
    "}",
];

const CLASS_THAT_RENDERS_ONE_OF_TWO_VIEWS = [
    "<?php",
    "",
    "final class ReadUserComponent extends Component",
    "{",
    "    public function render(): View",
    "    {",
    "        $roles = $this->roles->filter(function (Role $role): bool {",
    "            return $role->is_active;",
    "        });",
    "",
    "        if ($this->isTrashed) {",
    "            return view('own-user::trashed-user');",
    "        }",
    "",
    "        if ($this->isBlocked) {",
    "            return view('own-user::trashed-user');",
    "        }",
    "",
    '        $title = $this->preview("own-user::user-form");',
    "",
    "        return view(",
    '            view: "own-user::read-user",',
    '            data: ["roles" => $roles],',
    "        );",
    "    }",
    "}",
];

const CLASS_WITHOUT_RENDER = "<?php\n\nfinal class OwnUserForm extends Form\n{\n    public string $name = '';\n}\n";

function classThatRenders(viewName) {
    const lines = [
        "<?php",
        "",
        "final class AComponent extends Component",
        "{",
        "    public function render(): View",
        "    {",
        `        return view("${viewName}");`,
        "    }",
        "}",
    ];

    return lines.join("\n");
}

const OWN_USER = "app-modules/UsersModule/Sources/OwnUser";

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    "config/livewire.php": LIVEWIRE_CONFIG.join("\n"),
    "app/Livewire/Components/SidebarLinksComponent.php": classThatRenders("layouts::includes.app-sidebar-links"),
    "resources/views/components/layouts/includes/app-sidebar-links.blade.php": "",
    "resources/views/placeholders/spinner.blade.php": "",
    "resources/views/components/⚡counter/counter.php": "",
    "resources/views/components/⚡counter/counter.blade.php": "",
    "resources/views/components/⚡clock.blade.php": "",
    [`${OWN_USER}/Livewire/Components/OwnUserMenuComponent.php`]: classThatRenders("own-user::own-user-menu-component"),
    [`${OWN_USER}/Livewire/Components/ShowUsersComponent.php`]: CLASS_WITH_OTHER_METHODS.join("\n"),
    [`${OWN_USER}/Livewire/Components/ReadUserComponent.php`]: CLASS_THAT_RENDERS_ONE_OF_TWO_VIEWS.join("\n"),
    [`${OWN_USER}/Livewire/Components/CreateUserComponent.php`]: classThatRenders("own-user::user-form"),
    [`${OWN_USER}/Livewire/Components/UpdateUserComponent.php`]: classThatRenders("own-user::user-form"),
    [`${OWN_USER}/Livewire/Components/LostViewComponent.php`]: classThatRenders("own-user::no-such-view"),
    [`${OWN_USER}/Livewire/Components/notes.md`]: classThatRenders("own-user::user-form"),
    [`${OWN_USER}/Livewire/Forms/OwnUserForm.php`]: CLASS_WITHOUT_RENDER,
    [`${OWN_USER}/Livewire/Pages/OwnUserPage.php`]: classThatRenders("own-user::own-user-page"),
    [`${OWN_USER}/resources/views/pages/own-user-page.blade.php`]: "",
    [`${OWN_USER}/resources/views/components/own-user-menu-component.blade.php`]: "",
    [`${OWN_USER}/resources/views/components/includes/menu-links.blade.php`]: "",
    [`${OWN_USER}/resources/views/components/user-form.blade.php`]: "",
    [`${OWN_USER}/resources/views/components/trashed-user.blade.php`]: "",
    [`${OWN_USER}/resources/views/components/read-user.blade.php`]: "",
    [`${OWN_USER}/resources/views/pages/show-users-component.blade.php`]: "",
    [`${OWN_USER}/resources/views/notifications/send-code-notification.blade.php`]: "",
};

const FILES_OF_THE_PLAIN_PROJECT = {
    "artisan": "",
    "app/Livewire/Posts/CreatePost.php": classThatRenders("livewire.posts.create-post"),
    "app/Http/Livewire/OldCounter.php": classThatRenders("livewire.old-counter"),
    "resources/views/livewire/posts/create-post.blade.php": "",
    "resources/views/livewire/old-counter.blade.php": "",
    "resources/views/welcome.blade.php": "",
};

let projectFolder = "";
let plainProjectFolder = "";

function otherFilesIn(folderOfTheProject, relativePath) {
    const filePath = path.join(folderOfTheProject, relativePath);
    const otherFiles = livewire.findOtherFilesOf(folderOfTheProject, filePath);

    const relativePaths = otherFiles.map((otherFile) => {
        const relativePathOfTheOtherFile = path.relative(folderOfTheProject, otherFile);

        return relativePathOfTheOtherFile.split(path.sep).join("/");
    });

    return relativePaths.sort();
}

function otherFilesOf(relativePath) {
    return otherFilesIn(projectFolder, relativePath);
}

function otherFilesOfThePlainProject(relativePath) {
    return otherFilesIn(plainProjectFolder, relativePath);
}

before(() => {
    projectFolder = makeProject("laraplugs-vscode-livewire-", FILES_OF_THE_PROJECT);
    plainProjectFolder = makeProject("laraplugs-vscode-livewire-plain-", FILES_OF_THE_PLAIN_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
    fs.rmSync(plainProjectFolder, { recursive: true, force: true });
});

test("goes from a Livewire class to the view its render() gives back, and from the view back to the class", () => {
    const classFile = `${OWN_USER}/Livewire/Components/OwnUserMenuComponent.php`;
    const viewFile = `${OWN_USER}/resources/views/components/own-user-menu-component.blade.php`;

    assert.deepEqual(otherFilesOf(classFile), [viewFile]);
    assert.deepEqual(otherFilesOf(viewFile), [classFile]);
});

test("still goes from a class to its view after the names of the Livewire components were suggested", () => {
    const freshProjectFolder = makeProject("laraplugs-vscode-livewire-fresh-", FILES_OF_THE_PROJECT);
    const classFile = `${OWN_USER}/Livewire/Components/OwnUserMenuComponent.php`;
    const viewFile = `${OWN_USER}/resources/views/components/own-user-menu-component.blade.php`;
    const suggestions = suggester.findSuggestions(freshProjectFolder, "livewire-component");
    const suggestedNames = suggestions.map((suggestion) => suggestion.name);
    const viewFilesOfTheClass = otherFilesIn(freshProjectFolder, classFile);
    const classFilesOfTheView = otherFilesIn(freshProjectFolder, viewFile);

    fs.rmSync(freshProjectFolder, { recursive: true, force: true });

    assert.equal(suggestedNames.includes("own-user::own-user-menu-component"), true);
    assert.deepEqual(viewFilesOfTheClass, [viewFile]);
    assert.deepEqual(classFilesOfTheView, [classFile]);
});

test("goes between a page class of a sub-module and its view", () => {
    const classFile = `${OWN_USER}/Livewire/Pages/OwnUserPage.php`;
    const viewFile = `${OWN_USER}/resources/views/pages/own-user-page.blade.php`;

    assert.deepEqual(otherFilesOf(classFile), [viewFile]);
    assert.deepEqual(otherFilesOf(viewFile), [classFile]);
});

test("takes the view of render() only, not a view another method gives back", () => {
    const classFile = `${OWN_USER}/Livewire/Components/ShowUsersComponent.php`;
    const viewFile = `${OWN_USER}/resources/views/pages/show-users-component.blade.php`;
    const viewOfAnotherMethod = `${OWN_USER}/resources/views/notifications/send-code-notification.blade.php`;

    assert.deepEqual(otherFilesOf(classFile), [viewFile]);
    assert.deepEqual(otherFilesOf(viewFile), [classFile]);
    assert.deepEqual(otherFilesOf("resources/views/placeholders/spinner.blade.php"), []);
    assert.deepEqual(otherFilesOf(viewOfAnotherMethod), []);
});

test("finds the class of a view by what the class renders, whatever the class is called", () => {
    const classFile = "app/Livewire/Components/SidebarLinksComponent.php";
    const viewFile = "resources/views/components/layouts/includes/app-sidebar-links.blade.php";

    assert.deepEqual(otherFilesOf(classFile), [viewFile]);
    assert.deepEqual(otherFilesOf(viewFile), [classFile]);
});

test("offers every class that renders the same view, and reads only the PHP files", () => {
    const viewFile = `${OWN_USER}/resources/views/components/user-form.blade.php`;

    assert.deepEqual(otherFilesOf(viewFile), [
        `${OWN_USER}/Livewire/Components/CreateUserComponent.php`,
        `${OWN_USER}/Livewire/Components/UpdateUserComponent.php`,
    ]);
});

test("offers every view render() can give back, each once, and goes back from each of them", () => {
    const classFile = `${OWN_USER}/Livewire/Components/ReadUserComponent.php`;
    const firstViewFile = `${OWN_USER}/resources/views/components/trashed-user.blade.php`;
    const secondViewFile = `${OWN_USER}/resources/views/components/read-user.blade.php`;

    assert.deepEqual(otherFilesOf(classFile), [secondViewFile, firstViewFile]);
    assert.deepEqual(otherFilesOf(firstViewFile), [classFile]);
    assert.deepEqual(otherFilesOf(secondViewFile), [classFile]);
});

test("goes nowhere from a file that has no other file", () => {
    const cases = [
        `${OWN_USER}/Livewire/Forms/OwnUserForm.php`,
        `${OWN_USER}/Livewire/Components/LostViewComponent.php`,
        `${OWN_USER}/Livewire/Components/NoSuchComponent.php`,
        `${OWN_USER}/resources/views/components/includes/menu-links.blade.php`,
        "resources/views/components/⚡clock.blade.php",
        "artisan",
    ];

    for (const relativePath of cases) {
        assert.deepEqual(otherFilesOf(relativePath), [], relativePath);
    }
});

test("goes between the two files of a multi-file component", () => {
    const classFile = "resources/views/components/⚡counter/counter.php";
    const viewFile = "resources/views/components/⚡counter/counter.blade.php";

    assert.deepEqual(otherFilesOf(classFile), [viewFile]);
    assert.deepEqual(otherFilesOf(viewFile), [classFile]);
});

test("goes between class and view in a plain project, from both class folders", () => {
    const classFile = "app/Livewire/Posts/CreatePost.php";
    const viewFile = "resources/views/livewire/posts/create-post.blade.php";
    const classFileOfTheOldFolder = "app/Http/Livewire/OldCounter.php";
    const viewFileOfTheOldFolder = "resources/views/livewire/old-counter.blade.php";

    assert.deepEqual(otherFilesOfThePlainProject(classFile), [viewFile]);
    assert.deepEqual(otherFilesOfThePlainProject(viewFile), [classFile]);
    assert.deepEqual(otherFilesOfThePlainProject(classFileOfTheOldFolder), [viewFileOfTheOldFolder]);
    assert.deepEqual(otherFilesOfThePlainProject(viewFileOfTheOldFolder), [classFileOfTheOldFolder]);
    assert.deepEqual(otherFilesOfThePlainProject("resources/views/welcome.blade.php"), []);
});
