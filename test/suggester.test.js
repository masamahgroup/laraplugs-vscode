"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");

const finder = require("../finder");
const suggester = require("../suggester");
const { makeProject } = require("../test-support/make-project");

const LIVEWIRE_COMPONENT = "<?php\n\nfinal class A extends Component\n{\n}\n";

const LIVEWIRE_FORM = "<?php\n\nfinal class A extends Form\n{\n}\n";

const SINGLE_FILE_COMPONENT = "<?php\n\nuse Livewire\\Component;\n\nnew class extends Component {};\n?>\n\n<div></div>\n";

const SINGLE_FILE_COMPONENT_WITH_AN_ATTRIBUTE = "<?php\n\nnew #[Layout('layouts::app')] class extends Component {};\n?>\n";

const BLADE_FILE_WITH_PHP = "<?php\n\n$title = 'Reports';\n?>\n\n<div></div>\n";

const PHP_FILE_WITH_A_CLASS_WITHOUT_A_NAME = "<?php\n\nreturn new class {};\n";

const APP_CONFIG = [
    "<?php",
    "",
    "return [",
    '    "name" => env("APP_NAME", "LaraPlugs"),',
    "",
    "    /**",
    '     * A note with "a key" => in it.',
    "     */",
    '    "guards" => [',
    '        "web" => [',
    '            "driver" => "session",',
    "",
    '            "provider" => "users",',
    "        ],",
    "    ],",
    '    "links" => [',
    "        [",
    '            "label" => "Home",',
    "        ],",
    "        array(",
    '            "label" => "About",',
    "        ),",
    "    ],",
    '    "listeners" => [',
    "        SomeEvent::class => [",
    '            "queue" => "default",',
    "        ],",
    "    ],",
    '    "after" => true,',
    "];",
];

const USERS_CONFIG = [
    "<?php",
    "",
    "return [",
    '    "limits" => [',
    '        "per_page" => 10,',
    "    ],",
    '    "per_page" => 20,',
    "];",
];

const LIVEWIRE_CONFIG = [
    "<?php",
    "",
    "return [",
    "    'component_namespaces' => [",
    "        'layouts' => resource_path('views/components/layouts'),",
    "    ],",
    "];",
];

const USERS_ROUTES = [
    "<?php",
    "",
    'Route::prefix("api/users-module")->group(function (): void {',
    '    Route::get("/show-users", ShowUsersController::class)->name("show.users");',
    "});",
];

const ENV = [
    "APP_NAME=LaraPlugs",
    "APP_KEY=a-secret-value",
    "# DB_HOST=127.0.0.1",
    "export QUEUE_CONNECTION=sync",
    "# Note = not a key",
];

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    ".env": ENV.join("\n"),
    ".env.example": "APP_NAME=\nMAIL_HOST=\n",
    "config/app.php": APP_CONFIG.join("\n"),
    "config/livewire.php": LIVEWIRE_CONFIG.join("\n"),
    "config/notes.md": "",
    "routes/web.php": '<?php\n\nRoute::get("/", HomeController::class)->name("home");\n',
    "routes/console.php": "<?php\n",
    "app/Livewire/Components/SidebarLinksComponent.php": LIVEWIRE_COMPONENT,
    "app/Livewire/Forms/AccessForm.php": LIVEWIRE_FORM,
    "resources/views/welcome.blade.php": "",
    "resources/views/components/modal.blade.php": "",
    "resources/views/components/table/index.blade.php": "",
    "resources/views/components/layouts/app.blade.php": "",
    "resources/views/vendor/mail/html/message.blade.php": "",
    "resources/views/vendor/notifications/email.blade.php": "",
    "vendor/laravel/framework/src/Illuminate/Mail/resources/views/html/message.blade.php": "",
    "vendor/laravel/framework/src/Illuminate/Mail/resources/views/html/button.blade.php": "",
    "app-modules/UsersModule/Config/users-module.php": USERS_CONFIG.join("\n"),
    "app-modules/UsersModule/Routes/api.php": USERS_ROUTES.join("\n"),
    "app-modules/UsersModule/Sources/OwnUser/Livewire/Components/OwnUserMenuComponent.php": LIVEWIRE_COMPONENT,
    "app-modules/UsersModule/Sources/OwnUser/Livewire/Forms/OwnUserForm.php": LIVEWIRE_FORM,
    "app-modules/UsersModule/Sources/OwnUser/resources/views/components/own-user-menu-component.blade.php": "",
    "app-modules/UsersModule/Sources/OwnUser/resources/views/components/includes/menu-links.blade.php": "",
    "app-modules/UsersModule/Sources/OwnUser/resources/views/notifications/send-code-notification.blade.php": "",
    "app-modules/UsersModule/Sources/OwnUser/resources/views/pages/vendor/list.blade.php": "",
};

const LIVEWIRE_CONFIG_OF_THE_PLAIN_PROJECT = [
    "<?php",
    "",
    "return [",
    "    'component_locations' => [",
    "        resource_path('views/components'),",
    "        resource_path('views/screens'),",
    "    ],",
    "    'component_namespaces' => [",
    "        'pages' => resource_path('views/pages'),",
    "    ],",
    "];",
];

const FILES_OF_THE_PLAIN_PROJECT = {
    "artisan": "",
    "config/livewire.php": LIVEWIRE_CONFIG_OF_THE_PLAIN_PROJECT.join("\n"),
    "app/Livewire/Counter.php": "<?php\n\nclass Counter extends Component\n{\n}\n",
    "app/Livewire/Posts/CreatePost.php": LIVEWIRE_COMPONENT,
    "app/Livewire/Tables/UsersTable.php": "<?php\n\nfinal class UsersTable extends DataTableComponent\n{\n}\n",
    "app/Livewire/Forms/PostForm.php": LIVEWIRE_FORM,
    "app/Livewire/Concerns/WithSorting.php": "<?php\n\ntrait WithSorting\n{\n}\n",
    "app/Livewire/Actions/Logout.php": "<?php\n\nclass Logout\n{\n}\n",
    "app/Livewire/BasePage.php": "<?php\n\nabstract class BasePage extends Component\n{\n}\n",
    "app/Http/Livewire/OldCounter.php": LIVEWIRE_COMPONENT,
    "app/View/Components/Alert.php": "",
    "app/View/Components/Forms/TextInput.php": "",
    "resources/views/welcome.blade.php": "",
    "resources/views/livewire/counter.blade.php": "",
    "resources/views/components/alert.blade.php": "",
    "resources/views/components/card/card.blade.php": "",
    "resources/views/components/index.blade.php": "",
    "resources/views/components/⚡single-file.blade.php": "",
    "resources/views/components/⚡multi-file/multi-file.php": "",
    "resources/views/components/⚡multi-file/multi-file.blade.php": "",
    "resources/views/components/⚡half-made/half-made.php": "",
    "resources/views/screens/reports/sales-chart.blade.php": SINGLE_FILE_COMPONENT,
    "resources/views/screens/reports/plain.blade.php": "<div></div>\n",
    "resources/views/screens/reports/with-php.blade.php": BLADE_FILE_WITH_PHP,
    "resources/views/screens/with-attribute.blade.php": SINGLE_FILE_COMPONENT_WITH_AN_ATTRIBUTE,
    "resources/views/screens/helpers.php": PHP_FILE_WITH_A_CLASS_WITHOUT_A_NAME,
    "resources/views/screens/plain-multi/plain-multi.php": "",
    "resources/views/screens/plain-multi/plain-multi.blade.php": "",
    "resources/views/pages/⚡create-post.blade.php": "",
    "resources/views/vendor/notifications/email.blade.php": "",
    "vendor/laravel/framework/src/Illuminate/Mail/resources/views/html/panel.blade.php": "",
};

let projectFolder = "";
let plainProjectFolder = "";

function placeAt(lineWithTheCursor, lineTextBefore = "") {
    const character = lineWithTheCursor.indexOf("|");
    const lineText = lineWithTheCursor.replace("|", "");
    const place = suggester.findPlaceAt(lineText, character, lineTextBefore);

    return place === null ? null : `${place.kind} [${lineText.slice(place.start, place.end)}]`;
}

function namesOf(folderOfTheProject, kind) {
    const suggestions = suggester.findSuggestions(folderOfTheProject, kind);
    const names = suggestions.map((suggestion) => suggestion.name);

    return names.sort();
}

function detailOf(folderOfTheProject, kind, name) {
    const suggestions = suggester.findSuggestions(folderOfTheProject, kind);
    const suggestion = suggestions.find((found) => found.name === name);

    return suggestion.detail;
}

function namesThatOpenNothing(folderOfTheProject, kind) {
    const names = namesOf(folderOfTheProject, kind);

    return names.filter((name) => {
        const targets = finder.findTargets(folderOfTheProject, { kind, name });

        return targets.length === 0;
    });
}

before(() => {
    projectFolder = makeProject("laraplugs-vscode-suggester-", FILES_OF_THE_PROJECT);
    plainProjectFolder = makeProject("laraplugs-vscode-suggester-plain-", FILES_OF_THE_PLAIN_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
    fs.rmSync(plainProjectFolder, { recursive: true, force: true });
});

test("finds the place where a name is being typed, and what goes there", () => {
    const cases = [
        ['return view("|");', "view []"],
        ['return view("own-user::own|");', "view [own-user::own]"],
        ['return view(view: "wel|");', "view [wel]"],
        ['@include("own-user::includes.|")', "view [own-user::includes.]"],
        ['#[Layout("layouts::|")]', "view [layouts::]"],
        ["<livewire:|", "livewire-component []"],
        ["<livewire:own-user::own| />", "livewire-component [own-user::own]"],
        ["@livewire('|')", "livewire-component []"],
        ["$dispatchTo('cou|', 'saved')", "livewire-component [cou]"],
        ['"component" => "own-user::|",', "livewire-component [own-user::]"],
        ["<x-|", "blade-component []"],
        ["</x-lay|", "blade-component [lay]"],
        ["<x-layouts::a|", "blade-component [layouts::a]"],
        ['$name = config("app.|");', "config [app.]"],
        ['config()->integer("users-module.lim|")', "config [users-module.lim]"],
        ['return redirect()->route("users.|");', "route [users.]"],
        ['return to_route("|");', "route []"],
        ['$this->redirectRoute("us|");', "route [us]"],
        ['request()->routeIs("admin.|")', "route [admin.]"],
        ['Route::has("pass|")', "route [pass]"],
        ['URL::temporarySignedRoute("ver|", $expires)', "route [ver]"],
        ['"name" => env("APP_|", "Laravel"),', "env [APP_]"],
        ['Env::get("|")', "env []"],
        ['Env::getOrFail("APP_|")', "env [APP_]"],
        ['$response->assertSee("own-user::|");', "view-or-livewire-component [own-user::]"],
    ];

    for (const [lineWithTheCursor, expected] of cases) {
        const place = placeAt(lineWithTheCursor);

        assert.equal(place, expected, lineWithTheCursor);
    }
});

test("lets the place cover the rest of a name the cursor stands in", () => {
    const cases = [
        ['return view("own-user::own|er-menu", []);', "view [own-user::owner-menu]"],
        ['<x-mod|al name="a">', "blade-component [modal]"],
        ["<livewire:posts.|create-post />", "livewire-component [posts.create-post]"],
        ['config("app.|name")', "config [app.name]"],
    ];

    for (const [lineWithTheCursor, expected] of cases) {
        const place = placeAt(lineWithTheCursor);

        assert.equal(place, expected, lineWithTheCursor);
    }
});

test("finds no place where no name goes", () => {
    const cases = [
        '$text = "a plain |";',
        'return view("welcome", ["title" => "|"]);',
        '<div class="|">',
        '<x-modal name="|">',
        "<div x-da|",
        '$id = $request->route("|");',
        '$id = request()->route("|");',
        '$post = $this->route("po|");',
        'Notification::route("ma|", $email)',
        '@env("lo|")',
        'return redirect()->to("/ho|");',
        "$total = $price - |",
        'return view(|"welcome");',
    ];

    for (const lineWithTheCursor of cases) {
        const place = placeAt(lineWithTheCursor);

        assert.equal(place, null, lineWithTheCursor);
    }
});

test("finds the place on a line of its own by the call left open on the line above", () => {
    const cases = [
        ['"own-user::|",', "        return view(", "view [own-user::]"],
        ["'cou|',", "        @livewire(", "livewire-component [cou]"],
        ['"app.|",', "        $name = config(", "config [app.]"],
        ['"|",', "        return to_route(", "route []"],
        ['"own-user::|",', "        $names = [", "view-or-livewire-component [own-user::]"],
        ['"wel|",', "        $names = [", null],
    ];

    for (const [name, lineTextBefore, expected] of cases) {
        const lineWithTheCursor = `            ${name}`;
        const place = placeAt(lineWithTheCursor, lineTextBefore);

        assert.equal(place, expected, `${lineTextBefore} ${name}`);
    }
});

test("suggests the views of the project, of its sub-modules and of its other namespaces", () => {
    const names = namesOf(projectFolder, "view");

    assert.deepEqual(names, [
        "components.layouts.app",
        "components.modal",
        "components.table.index",
        "layouts::app",
        "mail::button",
        "mail::message",
        "notifications::email",
        "own-user::includes.menu-links",
        "own-user::own-user-menu-component",
        "own-user::send-code-notification",
        "own-user::vendor.list",
        "welcome",
    ]);
});

test("tells the file a suggested name stands for", () => {
    const viewsOfTheSubModule = "app-modules/UsersModule/Sources/OwnUser/resources/views";
    const detailOfTheView = detailOf(projectFolder, "view", "own-user::includes.menu-links");
    const detailOfTheConfigKey = detailOf(projectFolder, "config", "users-module.limits.per_page");
    const detailOfTheRoute = detailOf(projectFolder, "route", "show.users");
    const detailOfTheEnvKey = detailOf(projectFolder, "env", "MAIL_HOST");
    const detailOfTheEnvKeyOfBothFiles = detailOf(projectFolder, "env", "APP_NAME");
    const detailOfTheBladeComponent = detailOf(plainProjectFolder, "blade-component", "alert");

    assert.equal(detailOfTheView, `${viewsOfTheSubModule}/components/includes/menu-links.blade.php`);
    assert.equal(detailOfTheConfigKey, "app-modules/UsersModule/Config/users-module.php");
    assert.equal(detailOfTheRoute, "app-modules/UsersModule/Routes/api.php");
    assert.equal(detailOfTheEnvKey, ".env.example");
    assert.equal(detailOfTheEnvKeyOfBothFiles, ".env");
    assert.equal(detailOfTheBladeComponent, "app/View/Components/Alert.php");
});

test("suggests the views of a plain project, without the files of Livewire components", () => {
    const names = namesOf(plainProjectFolder, "view");

    assert.deepEqual(names, [
        "components.alert",
        "components.card.card",
        "components.index",
        "livewire.counter",
        "mail::panel",
        "notifications::email",
        "screens.plain-multi.plain-multi",
        "screens.reports.plain",
        "screens.reports.sales-chart",
        "screens.reports.with-php",
        "screens.with-attribute",
        "welcome",
    ]);
});

test("suggests the Livewire components of the project and of its sub-modules, and no form", () => {
    const names = namesOf(projectFolder, "livewire-component");

    assert.deepEqual(names, ["components.sidebar-links-component", "own-user::own-user-menu-component"]);
});

test("suggests the Livewire components of a plain project: classes, and files that are components", () => {
    const names = namesOf(plainProjectFolder, "livewire-component");

    assert.deepEqual(names, [
        "counter",
        "multi-file",
        "old-counter",
        "pages::create-post",
        "plain-multi",
        "posts.create-post",
        "reports.sales-chart",
        "single-file",
        "tables.users-table",
        "with-attribute",
    ]);
});

test("reads no class again while its file stays the same", (context) => {
    const appFolder = path.join(plainProjectFolder, "app");

    namesOf(plainProjectFolder, "livewire-component");

    const readFile = context.mock.method(fs, "readFileSync");

    namesOf(plainProjectFolder, "livewire-component");

    const filesRead = readFile.mock.calls.map((call) => call.arguments[0]);
    const classesRead = filesRead.filter((filePath) => filePath.startsWith(appFolder));

    assert.deepEqual(classesRead, []);
});

test("reads a class again once its file has changed", () => {
    const classFile = path.join(plainProjectFolder, "app", "Livewire", "Later.php");

    fs.writeFileSync(classFile, LIVEWIRE_FORM);

    const namesWhileItIsAForm = namesOf(plainProjectFolder, "livewire-component");

    fs.writeFileSync(classFile, LIVEWIRE_COMPONENT);

    const namesOnceItIsAComponent = namesOf(plainProjectFolder, "livewire-component");

    fs.rmSync(classFile);

    assert.equal(namesWhileItIsAForm.includes("later"), false);
    assert.equal(namesOnceItIsAComponent.includes("later"), true);
});

test("suggests the Blade components: shared, kept as an index file, of the layouts and of the emails", () => {
    const names = namesOf(projectFolder, "blade-component");

    assert.deepEqual(names, ["layouts.app", "layouts::app", "mail::button", "mail::message", "modal", "table"]);
});

test("suggests the Blade components of a plain project: classes and views, each name once", () => {
    const names = namesOf(plainProjectFolder, "blade-component");

    assert.deepEqual(names, ["alert", "card", "forms.text-input", "index", "mail::panel"]);
});

test("suggests the config files and their keys, and no key of a list without a name", () => {
    const names = namesOf(projectFolder, "config");

    assert.deepEqual(names, [
        "app",
        "app.after",
        "app.guards",
        "app.guards.web",
        "app.guards.web.driver",
        "app.guards.web.provider",
        "app.links",
        "app.listeners",
        "app.name",
        "livewire",
        "livewire.component_namespaces",
        "livewire.component_namespaces.layouts",
        "users-module",
        "users-module.limits",
        "users-module.limits.per_page",
        "users-module.per_page",
    ]);
});

test("suggests the route names of the project and of its modules", () => {
    const names = namesOf(projectFolder, "route");

    assert.deepEqual(names, ["home", "show.users"]);
});

test("suggests the env keys of both files, each once, and never a value", () => {
    const suggestions = suggester.findSuggestions(projectFolder, "env");
    const names = namesOf(projectFolder, "env");
    const everythingSuggested = JSON.stringify(suggestions);

    assert.deepEqual(names, ["APP_KEY", "APP_NAME", "DB_HOST", "MAIL_HOST", "QUEUE_CONNECTION"]);
    assert.equal(everythingSuggested.includes("a-secret-value"), false);
    assert.equal(everythingSuggested.includes("127.0.0.1"), false);
});

test("suggests views and Livewire components where a name could be either, each name once", () => {
    const names = namesOf(projectFolder, "view-or-livewire-component");
    const timesTheSharedNameIsThere = names.filter((name) => name === "own-user::own-user-menu-component").length;

    assert.equal(timesTheSharedNameIsThere, 1);
    assert.equal(names.includes("own-user::includes.menu-links"), true);
    assert.equal(names.includes("components.sidebar-links-component"), true);
});

test("suggests nothing for a project that has none of the folders", () => {
    const emptyProjectFolder = makeProject("laraplugs-vscode-suggester-empty-", { artisan: "" });
    const kinds = ["view", "livewire-component", "blade-component", "config", "route", "env"];
    const allNames = kinds.flatMap((kind) => namesOf(emptyProjectFolder, kind));

    fs.rmSync(emptyProjectFolder, { recursive: true, force: true });

    assert.deepEqual(allNames, []);
});

test("tells of each suggestion what kind of name it is", () => {
    const kinds = ["view", "livewire-component", "blade-component", "config", "route", "env"];

    for (const kind of kinds) {
        const suggestions = suggester.findSuggestions(projectFolder, kind);
        const kindsOfTheSuggestions = suggestions.map((suggestion) => suggestion.kind);
        const differentKinds = [...new Set(kindsOfTheSuggestions)];

        assert.deepEqual(differentKinds, [kind], kind);
    }
});

test("suggests only names that open a file", () => {
    const kinds = [
        "view",
        "livewire-component",
        "blade-component",
        "config",
        "route",
        "env",
        "view-or-livewire-component",
    ];

    for (const kind of kinds) {
        const namesOfTheProject = namesThatOpenNothing(projectFolder, kind);
        const namesOfThePlainProject = namesThatOpenNothing(plainProjectFolder, kind);

        assert.deepEqual(namesOfTheProject, [], kind);
        assert.deepEqual(namesOfThePlainProject, [], kind);
    }
});
