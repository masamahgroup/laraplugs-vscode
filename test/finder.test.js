"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");

const finder = require("../finder");
const { makeProject } = require("../test-support/make-project");

const USERS_CONFIG = [
    "<?php",
    "",
    "return [",
    '    "limits" => [',
    '        "per_page" => 10,',
    "    ],",
    '    "parts" => [',
    '        "limits" => [',
    '            "per_page" => 5,',
    "        ],",
    '        "card" => ["component" => "own-user::own-user-menu-component"],',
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

const WEB_ROUTES = [
    "<?php",
    "",
    'Route::get("/", HomeController::class)->name("home");',
];

const USERS_ROUTES = [
    "<?php",
    "",
    'Route::prefix("api/users-module")->group(function (): void {',
    '    Route::get("/show-users", ShowUsersController::class)->name("show.users");',
    "",
    '    Route::delete("/force-delete-user/{user}", ForceDeleteUserController::class)',
    "        ->withTrashed()",
    '        ->name("force.delete.user");',
    "});",
];

const ENV = [
    "APP_NAME=LaraPlugs",
    "",
    "# DB_CONNECTION=sqlite",
    "DB_CONNECTION=pgsql",
    "# DB_HOST=127.0.0.1",
    "APP_URL=http://localhost",
    "APP_URL=http://example.test",
];

const ENV_EXAMPLE = [
    "APP_NAME=",
    "DB_HOST=127.0.0.1",
    "MAIL_HOST=",
];

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    ".env": ENV.join("\n"),
    ".env.example": ENV_EXAMPLE.join("\n"),
    "config/app.php": '<?php\n\nreturn [\n    "name" => "LaraPlugs",\n];\n',
    "config/livewire.php": LIVEWIRE_CONFIG.join("\n"),
    "routes/web.php": WEB_ROUTES.join("\n"),
    "resources/views/welcome.blade.php": "",
    "resources/views/components/modal.blade.php": "",
    "resources/views/components/table/index.blade.php": "",
    "resources/views/components/layouts/app.blade.php": "",
    "resources/views/components/layouts/includes/app-sidebar-links.blade.php": "",
    "resources/views/vendor/mail/html/message.blade.php": "",
    "app-modules/UsersModule/Config/users-module.php": USERS_CONFIG.join("\n"),
    "app-modules/UsersModule/Routes/api.php": USERS_ROUTES.join("\n"),
    "app-modules/UsersModule/Sources/OwnUser/Livewire/Components/OwnUserMenuComponent.php": "",
    "app-modules/UsersModule/Sources/OwnUser/resources/views/components/own-user-menu-component.blade.php": "",
    "app-modules/UsersModule/Sources/OwnUser/resources/views/components/includes/menu-links.blade.php": "",
    "app-modules/UsersModule/Sources/OwnUser/resources/views/notifications/send-code-notification.blade.php": "",
    "app-modules/UsersModule/Sources/OwnUser/resources/views/components/only-a-view.blade.php": "",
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

const ROUTES_OF_THE_PLAIN_PROJECT = [
    "<?php",
    "",
    'Route::name("admin.")->group(function () {',
    '    Route::get("/users", UsersController::class)->name("users");',
    "});",
    "",
    'Route::resource("posts", PostController::class);',
    'Route::get("/login", LoginController::class)->name("login");',
];

const FILES_OF_THE_PLAIN_PROJECT = {
    "artisan": "",
    "config/app.php": '<?php\n\nreturn [\n    "name" => "Laravel",\n];\n',
    "config/livewire.php": LIVEWIRE_CONFIG_OF_THE_PLAIN_PROJECT.join("\n"),
    "routes/web.php": ROUTES_OF_THE_PLAIN_PROJECT.join("\n"),
    "routes/auth.php": '<?php\n\nRoute::post("/login", SignInController::class)->name("login");\n',
    "routes/notes.md": 'Route::get("/note", NoteController::class)->name("note");',
    "app/Livewire/Counter.php": "",
    "app/Livewire/Posts/CreatePost.php": "",
    "app/Http/Livewire/OldCounter.php": "",
    "app/View/Components/Alert.php": "",
    "app/View/Components/Forms/TextInput.php": "",
    "resources/views/welcome.blade.php": "",
    "resources/views/livewire/counter.blade.php": "",
    "resources/views/components/alert.blade.php": "",
    "resources/views/components/counter.blade.php": "",
    "resources/views/components/card/card.blade.php": "",
    "resources/views/components/⚡single-file.blade.php": "",
    "resources/views/components/⚡multi-file/multi-file.php": "",
    "resources/views/components/⚡multi-file/multi-file.blade.php": "",
    "resources/views/screens/reports/sales-chart.blade.php": "",
    "resources/views/pages/⚡create-post.blade.php": "",
    "resources/views/vendor/notifications/email.blade.php": "",
};

let projectFolder = "";
let plainProjectFolder = "";

function fileOfTheProject(relativePath) {
    return path.join(projectFolder, relativePath);
}

function targetsIn(folderOfTheProject, kind, name) {
    const targets = finder.findTargets(folderOfTheProject, { kind, name });

    return targets.map((target) => {
        const relativePath = path.relative(folderOfTheProject, target.filePath);
        const pathWithSlashes = relativePath.split(path.sep).join("/");

        return `${pathWithSlashes}:${target.line}`;
    });
}

function targetsOf(kind, name) {
    return targetsIn(projectFolder, kind, name);
}

function targetsOfThePlainProject(kind, name) {
    return targetsIn(plainProjectFolder, kind, name);
}

function nameUnderTheCursor(lineText, textUnderTheCursor, lineTextBefore = "") {
    const character = lineText.indexOf(textUnderTheCursor);
    const foundName = finder.findNameAt(lineText, character, lineTextBefore);

    return foundName === null ? null : `${foundName.kind} ${foundName.name}`;
}

before(() => {
    projectFolder = makeProject("laraplugs-vscode-", FILES_OF_THE_PROJECT);
    plainProjectFolder = makeProject("laraplugs-vscode-plain-", FILES_OF_THE_PLAIN_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
    fs.rmSync(plainProjectFolder, { recursive: true, force: true });
});

test("finds the project a file belongs to, however deep the file lies", () => {
    const deepFile = fileOfTheProject("app-modules/UsersModule/Sources/OwnUser/Livewire/Components/A.php");
    const foundFolder = finder.findProjectFolder(deepFile);

    assert.equal(foundFolder, projectFolder);
});

test("finds no project for a file that lies in none", () => {
    const fileOutside = path.join(os.tmpdir(), "a-file-in-no-project.php");
    const foundFolder = finder.findProjectFolder(fileOutside);

    assert.equal(foundFolder, null);
});

test("takes a plain Laravel project, without modules, for a project", () => {
    const fileInside = path.join(plainProjectFolder, "app", "Livewire", "Posts", "CreatePost.php");
    const foundFolder = finder.findProjectFolder(fileInside);

    assert.equal(foundFolder, plainProjectFolder);
});

test("reads the name under the cursor and what it names", () => {
    const cases = [
        ['return view("own-user::own-user-menu-component", []);', "own-user::", "view own-user::own-user-menu-component"],
        ['@include("own-user::includes.menu-links")', "includes", "view own-user::includes.menu-links"],
        ['$mail->markdown("own-user::send-code-notification", []);', "send-code", "view own-user::send-code-notification"],
        ['#[Layout("layouts::app")]', "layouts", "view layouts::app"],
        ['return view("welcome");', "welcome", "view welcome"],
        ["<livewire:own-user::own-user-menu-component />", "livewire:", "livewire-component own-user::own-user-menu-component"],
        ["@livewire('own-user::own-user-menu-component')", "own-user", "livewire-component own-user::own-user-menu-component"],
        ['"component" => "own-user::own-user-menu-component",', "own-user", "livewire-component own-user::own-user-menu-component"],
        ['<x-modal name="a">', "x-modal", "blade-component modal"],
        ["</x-modal>", "modal", "blade-component modal"],
        ['<x-layouts::app title="a">', "layouts", "blade-component layouts::app"],
        ["<x-mail::message>", "mail", "blade-component mail::message"],
        ['$name = config("app.name");', "app.name", "config app.name"],
        ['config()->integer("users-module.limits.per_page")', "users-module", "config users-module.limits.per_page"],
        ['Config::array("users-module.parts")', "parts", "config users-module.parts"],
        ['$response->assertSee("own-user::own-user-menu-component");', "own-user", "view-or-livewire-component own-user::own-user-menu-component"],
        ["<livewire:counter />", "counter", "livewire-component counter"],
        ['<livewire:posts.create-post :post="$post" />', "posts", "livewire-component posts.create-post"],
        ["<livewire:posts.createPost />", "posts", "livewire-component posts.createPost"],
        ["@livewire('counter')", "counter", "livewire-component counter"],
        ["Livewire::test('posts.create-post')", "posts", "livewire-component posts.create-post"],
        ["$dispatchTo('counter', 'saved')", "counter", "livewire-component counter"],
        ['$this->dispatch("saved")->to("pages::create-post");', "pages", "livewire-component pages::create-post"],
        ['return redirect()->route("users.show", $user);', "users", "route users.show"],
        ["<a href=\"{{ route('login') }}\">", "login", "route login"],
        ['return to_route("home");', "home", "route home"],
        ['request()->routeIs("admin.users")', "admin", "route admin.users"],
        ['Route::has("sanctum.csrf-cookie")', "sanctum", "route sanctum.csrf-cookie"],
        ['return route("api.v1.show_userProfile");', "api", "route api.v1.show_userProfile"],
        ['URL::temporarySignedRoute("verify", $expires)', "verify", "route verify"],
        ['$this->redirectRoute("own.user");', "own", "route own.user"],
        ['"name" => env("APP_NAME", "Laravel"),', "APP_NAME", "env APP_NAME"],
        ['$bucket = Env::get("AWS_S3_BUCKET");', "AWS_S3", "env AWS_S3_BUCKET"],
        ["$proxy = env('http_proxy');", "http_proxy", "env http_proxy"],
        ["$key = Env::getOrFail('APP_KEY');", "APP_KEY", "env APP_KEY"],
    ];

    for (const [lineText, textUnderTheCursor, expected] of cases) {
        const found = nameUnderTheCursor(lineText, textUnderTheCursor);

        assert.equal(found, expected, lineText);
    }
});

test("reads nothing where the cursor is on no name", () => {
    const cases = [
        ['return view("own-user::own-user-menu-component", []);', "return"],
        ["<x-slot:icon>", "x-slot"],
        ["<x-dynamic-component :component=\"$name\" />", "x-dynamic"],
        ['$text = "a plain text";', "plain"],
        ["<livewire:styles />", "styles"],
        ["<livewire:scripts />", "scripts"],
        ["<livewire:is :component=\"$name\" />", "is"],
        ['Route::view("welcome", "pages.welcome");', "welcome"],
        ['$html = Str::markdown("hello");', "hello"],
        ['return redirect()->to("home");', "home"],
        ['$value = $request->route("user_id");', "user_id"],
        ['$value = request()->route("token");', "token"],
        ['$model = $this->route("post");', "post"],
        ['Notification::route("mail", $email)', "mail"],
        ['@env("local")', "local"],
        ['putenv("APP_ENV=testing");', "APP_ENV"],
    ];

    for (const [lineText, textUnderTheCursor] of cases) {
        const found = nameUnderTheCursor(lineText, textUnderTheCursor);

        assert.equal(found, null, lineText);
    }
});

test("reads a name on a line of its own by the call left open on the line above", () => {
    const cases = [
        ["'own-user::own-user-menu-component',", '        action="$dispatchTo(', "livewire-component own-user::own-user-menu-component"],
        ["'own-user::own-user-menu-component',", "        return view(", "view own-user::own-user-menu-component"],
        ["'own-user::own-user-menu-component',", "        $names = [", "view-or-livewire-component own-user::own-user-menu-component"],
        ['"welcome",', "        return view(", "view welcome"],
        ["'counter',", "        @livewire(", "livewire-component counter"],
        ['"app.name",', "        $name = config(", "config app.name"],
        ['"users.show",', "        return to_route(", "route users.show"],
        ['"APP_NAME",', '        "name" => env(', "env APP_NAME"],
        ['"welcome",', "        $names = [", null],
        ['"home",', "        return redirect()->to(", null],
    ];

    for (const [name, lineTextBefore, expected] of cases) {
        const lineText = `            ${name}`;
        const textUnderTheCursor = name.slice(1, 5);
        const found = nameUnderTheCursor(lineText, textUnderTheCursor, lineTextBefore);

        assert.equal(found, expected, `${lineTextBefore} ${name}`);
    }
});

test("opens the view of a sub-module from whichever of its view folders holds it", () => {
    const views = "app-modules/UsersModule/Sources/OwnUser/resources/views";

    assert.deepEqual(targetsOf("view", "own-user::own-user-menu-component"), [
        `${views}/components/own-user-menu-component.blade.php:0`,
    ]);
    assert.deepEqual(targetsOf("view", "own-user::includes.menu-links"), [
        `${views}/components/includes/menu-links.blade.php:0`,
    ]);
    assert.deepEqual(targetsOf("view", "own-user::send-code-notification"), [
        `${views}/notifications/send-code-notification.blade.php:0`,
    ]);
});

test("opens a view of the layouts and a view without a namespace", () => {
    assert.deepEqual(targetsOf("view", "layouts::includes.app-sidebar-links"), [
        "resources/views/components/layouts/includes/app-sidebar-links.blade.php:0",
    ]);
    assert.deepEqual(targetsOf("view", "welcome"), ["resources/views/welcome.blade.php:0"]);
});

test("opens the class of a Livewire component", () => {
    assert.deepEqual(targetsOf("livewire-component", "own-user::own-user-menu-component"), [
        "app-modules/UsersModule/Sources/OwnUser/Livewire/Components/OwnUserMenuComponent.php:0",
    ]);
});

test("offers the view and the class when a name could be either, and only the one that is there", () => {
    const views = "app-modules/UsersModule/Sources/OwnUser/resources/views";

    assert.deepEqual(targetsOf("view-or-livewire-component", "own-user::own-user-menu-component"), [
        `${views}/components/own-user-menu-component.blade.php:0`,
        "app-modules/UsersModule/Sources/OwnUser/Livewire/Components/OwnUserMenuComponent.php:0",
    ]);
    assert.deepEqual(targetsOf("view-or-livewire-component", "own-user::only-a-view"), [
        `${views}/components/only-a-view.blade.php:0`,
    ]);
});

test("opens a Blade component: shared, kept as an index file, of the layouts and of the emails", () => {
    assert.deepEqual(targetsOf("blade-component", "modal"), ["resources/views/components/modal.blade.php:0"]);
    assert.deepEqual(targetsOf("blade-component", "table"), ["resources/views/components/table/index.blade.php:0"]);
    assert.deepEqual(targetsOf("blade-component", "layouts::app"), [
        "resources/views/components/layouts/app.blade.php:0",
    ]);
    assert.deepEqual(targetsOf("blade-component", "mail::message"), [
        "resources/views/vendor/mail/html/message.blade.php:0",
    ]);
});

test("opens the config of a module on the line of the key, and stays on the last key it finds", () => {
    const config = "app-modules/UsersModule/Config/users-module.php";

    assert.deepEqual(targetsOf("config", "users-module"), [`${config}:0`]);
    assert.deepEqual(targetsOf("config", "users-module.limits.per_page"), [`${config}:4`]);
    assert.deepEqual(targetsOf("config", "users-module.parts.limits.per_page"), [`${config}:8`]);
    assert.deepEqual(targetsOf("config", "users-module.per_page"), [`${config}:12`]);
    assert.deepEqual(targetsOf("config", "users-module.parts.card.component"), [`${config}:10`]);
    assert.deepEqual(targetsOf("config", "users-module.parts.nothing"), [`${config}:6`]);
    assert.deepEqual(targetsOf("config", "users-module.limits.card"), [`${config}:3`]);
});

test("opens a config of the project itself", () => {
    assert.deepEqual(targetsOf("config", "app.name"), ["config/app.php:3"]);
});

test("opens nothing for a name that no file stands behind", () => {
    const cases = [
        ["view", "own-user::no-such-view"],
        ["view", "no-such-namespace::a-view"],
        ["livewire-component", "own-user::no-such-component"],
        ["livewire-component", "no-such-namespace::a-component"],
        ["livewire-component", "no-such-component"],
        ["blade-component", "no-such-component"],
        ["config", "no-such-file.key"],
        ["route", "no.such.route"],
        ["env", "NO_SUCH_KEY"],
    ];

    for (const [kind, name] of cases) {
        assert.deepEqual(targetsOf(kind, name), [], name);
    }
});

test("opens a Livewire component of a plain project: its class, or its file when it has no class", () => {
    const cases = [
        ["counter", "app/Livewire/Counter.php:0"],
        ["posts.create-post", "app/Livewire/Posts/CreatePost.php:0"],
        ["posts.createPost", "app/Livewire/Posts/CreatePost.php:0"],
        ["old-counter", "app/Http/Livewire/OldCounter.php:0"],
        ["single-file", "resources/views/components/⚡single-file.blade.php:0"],
        ["multi-file", "resources/views/components/⚡multi-file/multi-file.php:0"],
        ["reports.sales-chart", "resources/views/screens/reports/sales-chart.blade.php:0"],
        ["pages::create-post", "resources/views/pages/⚡create-post.blade.php:0"],
    ];

    for (const [name, expected] of cases) {
        assert.deepEqual(targetsOfThePlainProject("livewire-component", name), [expected], name);
    }
});

test("looks for a Livewire component in the usual folders when the project names none", () => {
    assert.deepEqual(targetsOf("livewire-component", "modal"), ["resources/views/components/modal.blade.php:0"]);
});

test("opens a Blade component of a plain project: its class, its view, or both", () => {
    assert.deepEqual(targetsOfThePlainProject("blade-component", "alert"), [
        "app/View/Components/Alert.php:0",
        "resources/views/components/alert.blade.php:0",
    ]);
    assert.deepEqual(targetsOfThePlainProject("blade-component", "forms.text-input"), [
        "app/View/Components/Forms/TextInput.php:0",
    ]);
    assert.deepEqual(targetsOfThePlainProject("blade-component", "card"), [
        "resources/views/components/card/card.blade.php:0",
    ]);
});

test("opens a view, a published view of a package and a config of a plain project", () => {
    assert.deepEqual(targetsOfThePlainProject("view", "welcome"), ["resources/views/welcome.blade.php:0"]);
    assert.deepEqual(targetsOfThePlainProject("view", "livewire.counter"), [
        "resources/views/livewire/counter.blade.php:0",
    ]);
    assert.deepEqual(targetsOfThePlainProject("view", "notifications::email"), [
        "resources/views/vendor/notifications/email.blade.php:0",
    ]);
    assert.deepEqual(targetsOfThePlainProject("config", "app.name"), ["config/app.php:3"]);
});

test("opens a route on the line it gets its name on, in the routes of the project and of a module", () => {
    const routesOfTheModule = "app-modules/UsersModule/Routes/api.php";

    assert.deepEqual(targetsOf("route", "home"), ["routes/web.php:2"]);
    assert.deepEqual(targetsOf("route", "show.users"), [`${routesOfTheModule}:3`]);
    assert.deepEqual(targetsOf("route", "force.delete.user"), [`${routesOfTheModule}:7`]);
});

test("opens a route by its whole name: with the name of its group, or as an action of a resource", () => {
    assert.deepEqual(targetsOfThePlainProject("route", "admin.users"), ["routes/web.php:3"]);
    assert.deepEqual(targetsOfThePlainProject("route", "posts.show"), ["routes/web.php:6"]);
    assert.deepEqual(targetsOfThePlainProject("route", "users"), []);
});

test("offers every place that gives the same route name, and reads only the PHP files", () => {
    assert.deepEqual(targetsOfThePlainProject("route", "login"), ["routes/auth.php:2", "routes/web.php:7"]);
    assert.deepEqual(targetsOfThePlainProject("route", "note"), []);
});

test("opens an env key on the line that sets it, in the env file before the example file", () => {
    assert.deepEqual(targetsOf("env", "APP_NAME"), [".env:0"]);
    assert.deepEqual(targetsOf("env", "MAIL_HOST"), [".env.example:2"]);
});

test("opens an env key where it is commented out only when no line of the file sets it", () => {
    assert.deepEqual(targetsOf("env", "DB_CONNECTION"), [".env:3"]);
    assert.deepEqual(targetsOf("env", "DB_HOST"), [".env:4"]);
});

test("offers every line that sets the same env key", () => {
    assert.deepEqual(targetsOf("env", "APP_URL"), [".env:5", ".env:6"]);
});

test("opens no env key in a project without env files", () => {
    assert.deepEqual(targetsOfThePlainProject("env", "APP_NAME"), []);
});

test("keeps the answer to each question about a file apart, and asks again when the file changes", () => {
    const filePath = fileOfTheProject("kept-answers.txt");
    const countTheLines = (source) => source.split("\n").length;
    const findTheFirstLine = (source) => source.split("\n")[0];

    fs.writeFileSync(filePath, "first\nsecond");

    const numberOfLines = finder.askTheSourceOf(filePath, countTheLines);
    const firstLine = finder.askTheSourceOf(filePath, findTheFirstLine);
    const numberOfLinesAskedAgain = finder.askTheSourceOf(filePath, countTheLines);

    fs.appendFileSync(filePath, "\nthird");

    const numberOfLinesAfterTheChange = finder.askTheSourceOf(filePath, countTheLines);

    assert.equal(numberOfLines, 2);
    assert.equal(firstLine, "first");
    assert.equal(numberOfLinesAskedAgain, 2);
    assert.equal(numberOfLinesAfterTheChange, 3);
});
