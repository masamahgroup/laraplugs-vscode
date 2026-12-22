"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");

const routes = require("../routes");

function routeNamesOf(lines) {
    const text = lines.join("\n");
    const foundRoutes = routes.findRoutesIn(text);

    return foundRoutes.map((route) => route.name);
}

function routesWithTheirLinesOf(lines) {
    const text = lines.join("\n");
    const foundRoutes = routes.findRoutesIn(text);

    return foundRoutes.map((route) => `${route.name}:${route.line}`);
}

test("reads the name of a route, also when the name stands on a line of its own", () => {
    const routeNames = routeNamesOf([
        '<?php',
        '',
        'Route::get("/users/{user}", ShowUserController::class)->name("users.show");',
        '',
        'Route::get("/read-trashed-country/{id}", ReadTrashedCountryController::class)->name(',
        '    "read.trashed.country",',
        ');',
        '',
        'Route::delete("/force-delete-country/{country}", ForceDeleteCountryController::class)',
        '    ->withTrashed()',
        "    ->name('force.delete.country');",
    ]);

    assert.deepEqual(routeNames, ["users.show", "read.trashed.country", "force.delete.country"]);
});

test("reads the name that follows the function of a route, and no name inside a comment", () => {
    const routeNames = routeNamesOf([
        'Route::get("/", function () {',
        '    return view("welcome");',
        '})->name("home");',
        '',
        '// Route::get("/old", OldController::class)->name("old");',
        '# Route::get("/older", OldController::class)->name("older");',
        '/*',
        ' * Route::get("/oldest", OldController::class)->name("oldest");',
        ' */',
        'Route::get("/after", AfterController::class)->name("after");',
    ]);

    assert.deepEqual(routeNames, ["home", "after"]);
});

test("reads past a text that holds two slashes or a brace, and past a brace too many", () => {
    const routeNames = routeNamesOf([
        'Route::redirect("/docs", "https://example.com/docs")->name("docs");',
        'Route::get("/{", BraceController::class)->name("brace");',
        '});',
        'Route::get("/after", AfterController::class)->name("after");',
    ]);

    assert.deepEqual(routeNames, ["docs", "brace", "after"]);
});

test("reads no name that is put together from parts", () => {
    const routeNames = routeNamesOf([
        'Route::get("/users", UsersController::class)->name("users." . $kind);',
        'Route::get("/after", AfterController::class)->name("after");',
    ]);

    assert.deepEqual(routeNames, ["after"]);
});

test("gives a group no name of its own, and its routes their names as written", () => {
    const routeNames = routeNamesOf([
        'Route::prefix("api/countries-module")',
        '    ->middleware("api")',
        '    ->group(function (): void {',
        '        Route::middleware(["auth:sanctum"])->group(function (): void {',
        '            Route::post("/country", CreateCountryController::class)->name("create.country");',
        '        });',
        '',
        '        Route::get("/show-countries", ShowCountriesController::class)->name("show.countries");',
        '    });',
    ]);

    assert.deepEqual(routeNames, ["create.country", "show.countries"]);
});

test("puts the name of a group in front of the names of the routes inside it", () => {
    const routeNames = routeNamesOf([
        'Route::name("admin.")->prefix("admin")->group(function () {',
        '    Route::get("/users", UsersController::class)->name("users");',
        '',
        '    Route::as("reports.")->group(function () {',
        '        Route::get("/sales", SalesController::class)->name("sales");',
        '    });',
        '',
        '    Route::get("/roles", RolesController::class)->name("roles");',
        '});',
        '',
        'Route::group(["as" => "shop.", "prefix" => "shop"], function () {',
        '    Route::get("/cart", CartController::class)->name("cart");',
        '});',
        '',
        'Route::get("/outside", OutsideController::class)->name("outside");',
    ]);

    assert.deepEqual(routeNames, ["admin.users", "admin.reports.sales", "admin.roles", "shop.cart", "outside"]);
});

test("joins the parts of a name that one route is given in two steps", () => {
    const routeNames = routeNamesOf([
        'Route::name("admin.")->get("/users", UsersController::class)->name("users");',
    ]);

    assert.deepEqual(routeNames, ["admin.users"]);
});

test("gives a resource the names of its actions", () => {
    const routeNames = routeNamesOf([
        'Route::resource("posts", PostController::class);',
        'Route::apiResource("api/comments", CommentController::class);',
        'Route::get("/after", AfterController::class)->name("after");',
    ]);

    assert.deepEqual(routeNames, [
        "posts.index",
        "posts.create",
        "posts.store",
        "posts.show",
        "posts.edit",
        "posts.update",
        "posts.destroy",
        "comments.index",
        "comments.store",
        "comments.show",
        "comments.update",
        "comments.destroy",
        "after",
    ]);
});

test("gives a resource only the actions it keeps, with the name of its group in front", () => {
    const routeNames = routeNamesOf([
        'Route::name("admin.")->group(function () {',
        '    Route::resource("photos", PhotoController::class)->only(["index", "show"]);',
        '});',
        '',
        'Route::apiResource("comments", CommentController::class)->except("destroy")->middleware("auth");',
    ]);

    assert.deepEqual(routeNames, [
        "admin.photos.index",
        "admin.photos.show",
        "comments.index",
        "comments.store",
        "comments.show",
        "comments.update",
    ]);
});

test("gives no names for a resource that names its routes itself", () => {
    const routeNames = routeNamesOf([
        'Route::resource("tags", TagController::class)->names("labels");',
        'Route::resource("notes", NoteController::class)->name("create", "notes.build");',
    ]);

    assert.deepEqual(routeNames, []);
});

test("tells the line a route gets its name on, and for a resource the line of the resource", () => {
    const foundRoutes = routesWithTheirLinesOf([
        "<?php",
        "",
        'Route::get("/users/{user}", ShowUserController::class)->name("users.show");',
        "",
        'Route::get("/read-trashed-country/{id}", ReadTrashedCountryController::class)->name(',
        '    "read.trashed.country",',
        ");",
        "",
        'Route::delete("/force-delete-country/{country}", ForceDeleteCountryController::class)',
        "    ->withTrashed()",
        '    ->name("force.delete.country");',
        "",
        'Route::name("admin.")->group(function () {',
        '    Route::get("/users", UsersController::class)->name("users");',
        "",
        '    Route::resource("photos", PhotoController::class)',
        '        ->only(["index", "show"]);',
        "});",
    ]);

    assert.deepEqual(foundRoutes, [
        "users.show:2",
        "read.trashed.country:4",
        "force.delete.country:10",
        "admin.users:13",
        "admin.photos.index:15",
        "admin.photos.show:15",
    ]);
});
