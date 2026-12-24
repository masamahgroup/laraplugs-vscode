"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { after, before, test } = require("node:test");

const importer = require("../importer");
const { makeProject } = require("../test-support/make-project");

const FOLDERS_OF_CLASSES = String.raw`<?php

$vendorDir = dirname(__DIR__);
$baseDir = dirname($vendorDir);

return array(
    'Shop\\Package\\' => array($vendorDir . '/shop/package/src', $vendorDir . '/shop/package/more'),
    'Illuminate\\Support\\' => array($vendorDir . '/laravel/framework/src/Illuminate/Support'),
    'Gone\\' => array($vendorDir . '/gone/src'),
    'App\\' => array($baseDir . '/app'),
);
`;

const FILES_OF_CLASSES = String.raw`<?php

$vendorDir = dirname(__DIR__);
$baseDir = dirname($vendorDir);

return array(
    'App\\Models\\User' => $baseDir . '/app/Models/User.php',
    'App\\Models\\Deleted' => $baseDir . '/app/Models/Deleted.php',
    'Club\\User' => $vendorDir . '/club/classes/all.php',
);
`;

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    "vendor/composer/autoload_psr4.php": FOLDERS_OF_CLASSES,
    "vendor/composer/autoload_classmap.php": FILES_OF_CLASSES,
    "vendor/club/classes/all.php": "<?php",
    "vendor/shop/package/src/User.php": "<?php\nnamespace Shop\\Package;\nclass User {}\n",
    "vendor/shop/package/more/Money.php": "<?php\r\n\r\nnamespace Shop\\Package;\r\n\r\nfinal readonly class Money\r\n{\r\n}\r\n",
    "vendor/shop/package/tests/User.php": "<?php\nnamespace Shop\\Tests;\nclass User {}\n",
    "vendor/laravel/framework/src/Illuminate/Support/User.php": "<?php\nnamespace Illuminate\\Support;\nabstract class User {}\n",
    "app/Models/User.php": "<?php\n\nnamespace App\\Models;\n\nfinal class User extends Model\n{\n}\n",
    "app/Contracts/Closure.php": "<?php\n\nnamespace App\\Contracts;\n\ninterface Closure\n{\n}\n",
    "app/Enums/Status.php": "<?php\n\nnamespace App\\Enums;\n\nenum Status: int\n{\n}\n",
    "app/Traits/Status.php": "<?php\n\nnamespace App\\Traits;\n\ntrait Status\n{\n}\n",
    "app/Wrong/Status.php": "<?php\n\nnamespace App\\Elsewhere;\n\nclass Status\n{\n}\n",
    "app/helpers/Status.php": "<?php\n\nnamespace App\\helpers;\n\nclass StatusOfAnOrder\n{\n}\n",
};

let projectFolder = "";

function namesOfClassesNamed(className) {
    const foundClasses = importer.findClassesNamed(projectFolder, className);

    return foundClasses.map((foundClass) => foundClass.name);
}

function importInto(source, name) {
    const useLine = importer.makeUseLine(source, name);
    const lines = source.split("\n");
    const linesBefore = lines.slice(0, useLine.line);
    const linesAfter = lines.slice(useLine.line);

    return [...linesBefore, `${useLine.text}${linesAfter.join("\n")}`].join("\n");
}

function namesThatNeedAUseLine(source, className, names) {
    const foundClasses = names.map((name) => ({ name }));
    const classesToImport = importer.findClassesThatNeedAUseLine(source, className, foundClasses);

    return classesToImport.map((foundClass) => foundClass.name);
}

before(() => {
    projectFolder = makeProject("laraplugs-importer-", FILES_OF_THE_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
});

test("finds the class name the cursor stands on, also right behind it", () => {
    const line = '            "name" => TransformStringCast::class . ":capitalize",';
    const start = line.indexOf("TransformStringCast");
    const end = start + "TransformStringCast".length;

    const names = [start, start + 5, end].map((character) => importer.findClassNameAt(line, character));

    assert.deepEqual(names, ["TransformStringCast", "TransformStringCast", "TransformStringCast"]);
});

test("takes no variable, no member and no name with its namespace for a class to import", () => {
    const places = [
        ["$User = 1;", 2],
        ["$this->User;", 9],
        ["Status::ACTIVE;", 10],
        ["new \\App\\Models\\User();", 18],
        ["App\\Models\\User::class", 13],
        ["return (1);", 8],
    ];

    const names = places.map(([line, character]) => importer.findClassNameAt(line, character));

    assert.deepEqual(names, [null, null, null, null, null, null]);
});

test("finds the classes with a name in the project, in Laravel and in the packages, in this order", () => {
    const foundClasses = importer.findClassesNamed(projectFolder, "User");

    const expected = [
        { name: "App\\Models\\User", place: "app/Models/User.php" },
        { name: "Illuminate\\Support\\User", place: "vendor/laravel/framework/src/Illuminate/Support/User.php" },
        { name: "Club\\User", place: "vendor/club/classes/all.php" },
        { name: "Shop\\Package\\User", place: "vendor/shop/package/src/User.php" },
    ];

    assert.deepEqual(foundClasses, expected);
});

test("finds the classes of PHP itself behind those of the project", () => {
    const foundClasses = importer.findClassesNamed(projectFolder, "Closure");

    const expected = [
        { name: "App\\Contracts\\Closure", place: "app/Contracts/Closure.php" },
        { name: "Closure", place: "PHP" },
    ];

    assert.deepEqual(foundClasses, expected);
    assert.deepEqual(namesOfClassesNamed("Throwable"), ["Throwable"]);
    assert.deepEqual(namesOfClassesNamed("Randomizer"), ["Random\\Randomizer"]);
});

test("finds enums, traits and a file with the line endings of Windows, but no file that holds another class", () => {
    assert.deepEqual(namesOfClassesNamed("Status"), ["App\\Enums\\Status", "App\\Traits\\Status"]);
    assert.deepEqual(namesOfClassesNamed("Money"), ["Shop\\Package\\Money"]);
});

test("finds no class that was deleted and none in a project without its packages", () => {
    const projectWithoutPackages = makeProject("laraplugs-importer-empty-", { artisan: "" });
    const foundClasses = importer.findClassesNamed(projectWithoutPackages, "User");

    fs.rmSync(projectWithoutPackages, { recursive: true, force: true });

    assert.deepEqual(namesOfClassesNamed("Deleted"), []);
    assert.deepEqual(foundClasses, []);
});

test("knows which class a file has imported already", () => {
    const source = [
        "<?php",
        "",
        "namespace App;",
        "",
        "use App\\Models\\User;",
        "use App\\Models\\{",
        "    Post,",
        "    Tag as Label,",
        "};",
        "use Illuminate\\Http\\Request as HttpRequest, Closure;",
        "use function Pest\\Laravel\\json;",
        "",
        "final class Page",
        "{",
        "    use HasFactory;",
        "use HasUuids;",
        "}",
    ].join("\n");

    const names = ["User", "Post", "Label", "HttpRequest", "Closure", "Tag", "Request", "json", "HasFactory", "HasUuids"];
    const importedClasses = names.map((name) => importer.findImportedClass(source, name));

    assert.deepEqual(importedClasses, [
        "App\\Models\\User",
        "App\\Models\\Post",
        "App\\Models\\Tag",
        "Illuminate\\Http\\Request",
        "Closure",
        null,
        null,
        null,
        null,
        null,
    ]);
});

test("leaves out the classes that a file reaches without a use line", () => {
    const names = ["App\\Models\\User", "Shop\\User", "User"];
    const sourceInTheSameNamespace = "<?php\n\nnamespace App\\Models;\n\nclass Post\n{\n}\n";
    const sourceWithoutANamespace = "<?php\n\nreturn User::class;\n";
    const sourceOfTheClass = "<?php\n\nnamespace App;\n\nclass User\n{\n}\n";

    assert.deepEqual(namesThatNeedAUseLine(sourceInTheSameNamespace, "User", names), ["Shop\\User", "User"]);
    assert.deepEqual(namesThatNeedAUseLine(sourceWithoutANamespace, "User", names), names.slice(0, 2));
    assert.deepEqual(namesThatNeedAUseLine(sourceOfTheClass, "User", names), []);
});

test("puts the use line at its place in the alphabet", () => {
    const linesOfTheSource = [
        "<?php",
        "",
        "namespace App\\Models;",
        "",
        "use App\\Enums\\Status;",
        "use AppModules\\UsersModule\\Models\\User;",
        "",
        "use function Pest\\Laravel\\json;",
        "",
        "class Post",
    ];

    const source = linesOfTheSource.join("\n");
    const linesFor = (name) => importInto(source, name).split("\n").slice(3, 9);

    assert.deepEqual(linesFor("App\\Casts\\Text"), [
        "",
        "use App\\Casts\\Text;",
        "use App\\Enums\\Status;",
        "use AppModules\\UsersModule\\Models\\User;",
        "",
        "use function Pest\\Laravel\\json;",
    ]);

    assert.deepEqual(linesFor("App\\Traits\\HasFactory").slice(1, 4), [
        "use App\\Enums\\Status;",
        "use App\\Traits\\HasFactory;",
        "use AppModules\\UsersModule\\Models\\User;",
    ]);

    assert.deepEqual(linesFor("Throwable").slice(2, 5), [
        "use AppModules\\UsersModule\\Models\\User;",
        "use Throwable;",
        "",
    ]);
});

test("puts the first use line below the namespace, the strict types or the start of the file", () => {
    const sources = [
        ["<?php\n\ndeclare(strict_types=1);\n\nnamespace App;\n", "\nclass Page {}"],
        ["<?php\n\ndeclare(strict_types=1);\n", "\nreturn Page::class;"],
        ["<?php\n", "\nreturn Page::class;"],
    ];

    for (const [start, rest] of sources) {
        const sourceWithTheUseLine = importInto(`${start}${rest}`, "Shop\\User");

        assert.equal(sourceWithTheUseLine, `${start}\nuse Shop\\User;\n${rest}`);
    }

    const sourceWithoutAnEmptyLine = importInto("<?php\nreturn User::class;", "Shop\\User");

    assert.equal(sourceWithoutAnEmptyLine, "<?php\n\nuse Shop\\User;\n\nreturn User::class;");
});
