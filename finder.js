"use strict";

const fs = require("node:fs");
const path = require("node:path");

const VIEW_FOLDERS_OF_A_SUB_MODULE = ["components", "pages", "notifications", "mails"];

const CLASS_FOLDERS_OF_LIVEWIRE = ["app/Livewire", "app/Http/Livewire"];

const USUAL_COMPONENT_LOCATIONS_OF_LIVEWIRE = ["views/components", "views/livewire"];

const EMOJI_OF_A_LIVEWIRE_FILE = "⚡";

const NAME_OF_THE_ARGUMENT = String.raw`(?:[a-z_]+:\s*)?`;

const NAME_WITH_A_NAMESPACE = String.raw`[a-z0-9-]+::[a-z0-9._-]+`;

const NAME_WITH_OR_WITHOUT_A_NAMESPACE = String.raw`(?:[a-z0-9-]+::)?[a-z0-9._-]+`;

const NAME_OF_A_LIVEWIRE_COMPONENT = String.raw`(?:[a-z0-9-]+::)?[A-Za-z0-9._-]+`;

const CALLS_THAT_TAKE_A_NAME = [
    {
        kind: "config",
        call: String.raw`(?:\bconfig\(\)->[A-Za-z]+|\bConfig::[A-Za-z]+|\bconfig)\(`,
        name: String.raw`[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*`,
    },
    {
        kind: "livewire-component",
        call: String.raw`(?:@livewire|Livewire::[a-z]+|dispatchTo)\(`,
        name: NAME_OF_A_LIVEWIRE_COMPONENT,
    },
    {
        kind: "livewire-component",
        call: String.raw`->to\(`,
        name: NAME_WITH_A_NAMESPACE,
    },
    {
        kind: "view",
        call: String.raw`(?:\bview|\bmarkdown|@include(?:If)?|@extends|#\[Layout|View::(?:make|exists))\(`,
        name: NAME_WITH_OR_WITHOUT_A_NAMESPACE,
    },
];

const PATTERNS_OF_CALLS = CALLS_THAT_TAKE_A_NAME.map((callWithAName) => {
    const startOfTheName = String.raw`\s*${NAME_OF_THE_ARGUMENT}["'](?<name>${callWithAName.name})`;

    return {
        kind: callWithAName.kind,
        nameInTheCall: new RegExp(`${callWithAName.call}${startOfTheName}`, "g"),
        callLeftOpen: new RegExp(String.raw`${callWithAName.call}\s*$`),
        nameOnTheNextLine: new RegExp(`^${startOfTheName}`, "g"),
    };
});

const PATTERNS_OF_TAGS = [
    {
        kind: "livewire-component",
        expression: new RegExp(`<(?<text>livewire:(?<name>${NAME_OF_A_LIVEWIRE_COMPONENT}))`, "g"),
    },
    {
        kind: "blade-component",
        expression: /<\/?(?<text>x-(?<name>[a-z0-9-]+(?:::[a-z0-9.-]+|(?:\.[a-z0-9-]+)*)))/g,
    },
];

const PATTERNS_OF_OTHER_PLACES = [
    {
        kind: "livewire-component",
        expression: new RegExp(`["']component["']\\s*=>\\s*["'](?<name>${NAME_WITH_A_NAMESPACE})`, "g"),
    },
    {
        kind: "view-or-livewire-component",
        expression: new RegExp(`["'](?<name>${NAME_WITH_A_NAMESPACE})(?=["'])`, "g"),
    },
];

const NAMES_LEFT_OUT_BY_KIND = {
    "blade-component": ["slot", "dynamic-component"],
    "livewire-component": ["styles", "scripts", "script-config", "dynamic-component"],
};

const KEY_OF_A_CONFIG_LINE = /^\s*["'](?<key>[^"']+)["']\s*=>/;

const COMPONENT_NAMESPACE_OF_LIVEWIRE =
    /["'](?<name>[a-z0-9-]+)["']\s*=>\s*resource_path\(\s*["'](?<folder>[^"']+)["']\s*\)/g;

const COMPONENT_LOCATION_OF_LIVEWIRE = /^\s*resource_path\(\s*["'](?<folder>[^"']+)["']\s*\)\s*,?\s*$/gm;

function findProjectFolder(filePath) {
    let folder = path.dirname(filePath);

    while (true) {
        const artisanFile = path.join(folder, "artisan");

        if (fs.existsSync(artisanFile)) {
            return folder;
        }

        const folderAbove = path.dirname(folder);

        if (folderAbove === folder) {
            return null;
        }

        folder = folderAbove;
    }
}

function findNamesOn(lineText, lineTextBefore = "") {
    const patterns = findPatternsAfter(lineTextBefore);
    const foundNames = [];

    for (const pattern of patterns) {
        const matches = lineText.matchAll(pattern.expression);

        for (const match of matches) {
            const name = match.groups.name;
            const text = match.groups.text ?? name;
            const end = match.index + match[0].length;
            const start = end - text.length;
            const foundName = { kind: pattern.kind, name, start, end };

            if (checkIfNameIsLeftOut(foundName)) {
                continue;
            }

            foundNames.push(foundName);
        }
    }

    return foundNames;
}

function findPatternsAfter(lineTextBefore) {
    const patterns = [...PATTERNS_OF_TAGS];

    for (const patternOfCall of PATTERNS_OF_CALLS) {
        patterns.push({ kind: patternOfCall.kind, expression: patternOfCall.nameInTheCall });

        if (patternOfCall.callLeftOpen.test(lineTextBefore)) {
            patterns.push({ kind: patternOfCall.kind, expression: patternOfCall.nameOnTheNextLine });
        }
    }

    patterns.push(...PATTERNS_OF_OTHER_PLACES);

    return patterns;
}

function checkIfNameIsLeftOut(foundName) {
    const namesLeftOut = NAMES_LEFT_OUT_BY_KIND[foundName.kind] ?? [];

    return namesLeftOut.includes(foundName.name);
}

function findNameAt(lineText, character, lineTextBefore = "") {
    const foundNames = findNamesOn(lineText, lineTextBefore);
    const foundName = foundNames.find((found) => character >= found.start && character <= found.end);

    return foundName ?? null;
}

function findTargets(projectFolder, foundName) {
    const findersByKind = {
        "view": findViewTargets,
        "livewire-component": findLivewireComponentTargets,
        "view-or-livewire-component": findViewOrLivewireComponentTargets,
        "blade-component": findBladeComponentTargets,
        "config": findConfigTargets,
    };

    const findTargetsOfTheKind = findersByKind[foundName.kind];

    return findTargetsOfTheKind(projectFolder, foundName.name);
}

function findViewTargets(projectFolder, viewName) {
    const { namespace, relativePath } = splitName(viewName);
    const viewFolders = findViewFolders(projectFolder, namespace);
    const viewFiles = viewFolders.map((folder) => path.join(folder, `${relativePath}.blade.php`));

    return makeTargetOfFirstExistingFile(viewFiles);
}

function findBladeComponentTargets(projectFolder, componentName) {
    const { namespace, relativePath } = splitName(componentName);
    const hasNoNamespace = namespace === null;
    const sharedComponentsFolder = path.join(projectFolder, "resources", "views", "components");
    const componentFolders = hasNoNamespace ? [sharedComponentsFolder] : findViewFolders(projectFolder, namespace);
    const lastName = path.basename(relativePath);
    const viewFiles = [];

    for (const folder of componentFolders) {
        viewFiles.push(path.join(folder, `${relativePath}.blade.php`));
        viewFiles.push(path.join(folder, relativePath, "index.blade.php"));
        viewFiles.push(path.join(folder, relativePath, `${lastName}.blade.php`));
    }

    const classPath = studlyPath(relativePath);
    const classFile = path.join(projectFolder, "app", "View", "Components", `${classPath}.php`);
    const classFiles = hasNoNamespace ? [classFile] : [];
    const classTargets = makeTargetOfFirstExistingFile(classFiles);
    const viewTargets = makeTargetOfFirstExistingFile(viewFiles);

    return [...classTargets, ...viewTargets];
}

function findLivewireComponentTargets(projectFolder, componentName) {
    const { namespace, relativePath } = splitName(componentName);
    const classFiles = findClassFilesOfALivewireComponent(projectFolder, namespace, relativePath);
    const viewFiles = findViewFilesOfALivewireComponent(projectFolder, namespace, relativePath);

    return makeTargetOfFirstExistingFile([...classFiles, ...viewFiles]);
}

function findClassFilesOfALivewireComponent(projectFolder, namespace, relativePath) {
    const classPath = studlyPath(relativePath);
    const classFolders = findClassFoldersOfLivewire(projectFolder, namespace);

    return classFolders.map((folder) => path.join(folder, `${classPath}.php`));
}

function findClassFoldersOfLivewire(projectFolder, namespace) {
    if (namespace === null) {
        return CLASS_FOLDERS_OF_LIVEWIRE.map((folder) => path.join(projectFolder, folder));
    }

    const subModuleFolders = findSubModuleFolders(projectFolder);
    const subModuleFolder = subModuleFolders.get(namespace);

    if (subModuleFolder === undefined) {
        return [];
    }

    return [path.join(subModuleFolder, "Livewire", "Components")];
}

function findViewFilesOfALivewireComponent(projectFolder, namespace, relativePath) {
    const folders = findViewFoldersOfLivewire(projectFolder, namespace);
    const folderInside = path.dirname(relativePath);
    const lastName = path.basename(relativePath);
    const lastNameWithEmoji = `${EMOJI_OF_A_LIVEWIRE_FILE}${lastName}`;
    const viewFiles = [];

    for (const folder of folders) {
        const folderOfTheComponent = path.join(folder, folderInside);

        viewFiles.push(path.join(folderOfTheComponent, lastNameWithEmoji, `${lastName}.php`));
        viewFiles.push(path.join(folderOfTheComponent, lastName, `${lastName}.php`));
        viewFiles.push(path.join(folderOfTheComponent, `${lastNameWithEmoji}.blade.php`));
        viewFiles.push(path.join(folderOfTheComponent, `${lastName}.blade.php`));
    }

    return viewFiles;
}

function findViewFoldersOfLivewire(projectFolder, namespace) {
    const livewireConfig = readLivewireConfig(projectFolder);

    if (namespace === null) {
        return findComponentLocationFolders(projectFolder, livewireConfig);
    }

    const componentNamespaceFolders = findComponentNamespaceFolders(projectFolder, livewireConfig);
    const componentNamespaceFolder = componentNamespaceFolders.get(namespace);

    if (componentNamespaceFolder === undefined) {
        return [];
    }

    return [componentNamespaceFolder];
}

function findViewOrLivewireComponentTargets(projectFolder, name) {
    const viewTargets = findViewTargets(projectFolder, name);
    const livewireComponentTargets = findLivewireComponentTargets(projectFolder, name);

    return [...viewTargets, ...livewireComponentTargets];
}

function findConfigTargets(projectFolder, configKey) {
    const [fileName, ...keys] = configKey.split(".");
    const configFiles = findConfigFiles(projectFolder, fileName);
    const targets = [];

    for (const configFile of configFiles) {
        const text = fs.readFileSync(configFile, "utf8");
        const line = findLineOfKeys(text, keys);

        targets.push({ filePath: configFile, line });
    }

    return targets;
}

function findConfigFiles(projectFolder, fileName) {
    const modulesFolder = path.join(projectFolder, "app-modules");
    const moduleNames = findNamesOfFoldersIn(modulesFolder);
    const configFiles = [path.join(projectFolder, "config", `${fileName}.php`)];

    for (const moduleName of moduleNames) {
        configFiles.push(path.join(modulesFolder, moduleName, "Config", `${fileName}.php`));
    }

    return configFiles.filter((configFile) => fs.existsSync(configFile));
}

function findLineOfKeys(text, keys) {
    const lines = text.split(/\r?\n/);
    let lineOfLastFoundKey = 0;
    let firstLineToSearch = 0;
    let indentOfParent = -1;

    for (const key of keys) {
        const lineOfKey = findLineOfKeyInBlock(lines, key, firstLineToSearch, indentOfParent);

        if (lineOfKey === null) {
            break;
        }

        lineOfLastFoundKey = lineOfKey;
        firstLineToSearch = lineOfKey + 1;
        indentOfParent = findIndentOf(lines[lineOfKey]);
    }

    return lineOfLastFoundKey;
}

function findLineOfKeyInBlock(lines, key, firstLineToSearch, indentOfParent) {
    let indentOfKeysInBlock = null;

    for (let lineNumber = firstLineToSearch; lineNumber < lines.length; lineNumber++) {
        const line = lines[lineNumber];
        const lineIsBlank = line.trim() === "";

        if (lineIsBlank) {
            continue;
        }

        const indentOfLine = findIndentOf(line);

        if (indentOfLine <= indentOfParent) {
            return null;
        }

        const keyOfLine = line.match(KEY_OF_A_CONFIG_LINE)?.groups.key ?? null;

        if (keyOfLine === null) {
            continue;
        }

        indentOfKeysInBlock ??= indentOfLine;

        if (indentOfLine === indentOfKeysInBlock && keyOfLine === key) {
            return lineNumber;
        }
    }

    return null;
}

function findIndentOf(line) {
    return line.length - line.trimStart().length;
}

function findViewFolders(projectFolder, namespace) {
    const viewsFolder = path.join(projectFolder, "resources", "views");

    if (namespace === null) {
        return [viewsFolder];
    }

    const subModuleFolders = findSubModuleFolders(projectFolder);
    const subModuleFolder = subModuleFolders.get(namespace);

    if (subModuleFolder !== undefined) {
        return VIEW_FOLDERS_OF_A_SUB_MODULE.map((viewFolder) =>
            path.join(subModuleFolder, "resources", "views", viewFolder),
        );
    }

    if (namespace === "mail") {
        return [
            path.join(viewsFolder, "vendor", "mail", "html"),
            path.join(projectFolder, "vendor/laravel/framework/src/Illuminate/Mail/resources/views/html"),
        ];
    }

    const livewireConfig = readLivewireConfig(projectFolder);
    const componentNamespaceFolders = findComponentNamespaceFolders(projectFolder, livewireConfig);
    const componentNamespaceFolder = componentNamespaceFolders.get(namespace);

    if (componentNamespaceFolder !== undefined) {
        return [componentNamespaceFolder];
    }

    return [path.join(viewsFolder, "vendor", namespace)];
}

function findSubModuleFolders(projectFolder) {
    const modulesFolder = path.join(projectFolder, "app-modules");
    const moduleNames = findNamesOfFoldersIn(modulesFolder);
    const subModuleFolders = new Map();

    for (const moduleName of moduleNames) {
        const sourcesFolder = path.join(modulesFolder, moduleName, "Sources");
        const subModuleNames = findNamesOfFoldersIn(sourcesFolder);

        for (const subModuleName of subModuleNames) {
            const namespace = kebabCase(subModuleName);
            const subModuleFolder = path.join(sourcesFolder, subModuleName);

            subModuleFolders.set(namespace, subModuleFolder);
        }
    }

    return subModuleFolders;
}

function readLivewireConfig(projectFolder) {
    const livewireConfigFile = path.join(projectFolder, "config", "livewire.php");

    if (!fs.existsSync(livewireConfigFile)) {
        return "";
    }

    return fs.readFileSync(livewireConfigFile, "utf8");
}

function findComponentNamespaceFolders(projectFolder, livewireConfig) {
    const matches = livewireConfig.matchAll(COMPONENT_NAMESPACE_OF_LIVEWIRE);
    const componentNamespaceFolders = new Map();

    for (const match of matches) {
        const folder = path.join(projectFolder, "resources", match.groups.folder);

        componentNamespaceFolders.set(match.groups.name, folder);
    }

    return componentNamespaceFolders;
}

function findComponentLocationFolders(projectFolder, livewireConfig) {
    const matches = [...livewireConfig.matchAll(COMPONENT_LOCATION_OF_LIVEWIRE)];
    const writtenLocations = matches.map((match) => match.groups.folder);
    const hasWrittenLocations = writtenLocations.length > 0;
    const locations = hasWrittenLocations ? writtenLocations : USUAL_COMPONENT_LOCATIONS_OF_LIVEWIRE;

    return locations.map((location) => path.join(projectFolder, "resources", location));
}

function findNamesOfFoldersIn(folder) {
    if (!fs.existsSync(folder)) {
        return [];
    }

    const entries = fs.readdirSync(folder, { withFileTypes: true });
    const folders = entries.filter((entry) => entry.isDirectory());

    return folders.map((entry) => entry.name);
}

function splitName(name) {
    const parts = name.split("::");
    const hasNamespace = parts.length === 2;
    const namespace = hasNamespace ? parts[0] : null;
    const dottedPath = hasNamespace ? parts[1] : parts[0];
    const relativePath = dottedPath.split(".").join("/");

    return { namespace, relativePath };
}

function makeTargetOfFirstExistingFile(filePaths) {
    const firstExistingFile = filePaths.find((filePath) => fs.existsSync(filePath));

    if (firstExistingFile === undefined) {
        return [];
    }

    return [{ filePath: firstExistingFile, line: 0 }];
}

function kebabCase(value) {
    const withDashes = value.replace(/(.)(?=[A-Z])/g, "$1-");

    return withDashes.toLowerCase();
}

function studlyCase(value) {
    const words = value.split(/[-_]/);
    const capitalisedWords = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1));

    return capitalisedWords.join("");
}

function studlyPath(relativePath) {
    const partsOfThePath = relativePath.split("/");
    const partsOfTheClass = partsOfThePath.map(studlyCase);

    return partsOfTheClass.join("/");
}

module.exports = { findProjectFolder, findNamesOn, findNameAt, findTargets };
