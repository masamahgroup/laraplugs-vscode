"use strict";

const fs = require("node:fs");
const path = require("node:path");

const env = require("./env");
const routes = require("./routes");

const VIEW_FOLDERS_OF_A_SUB_MODULE = ["components", "pages", "notifications", "mails"];

const CLASS_FOLDERS_OF_LIVEWIRE = ["app/Livewire", "app/Http/Livewire"];

const CLASS_FOLDER_OF_BLADE_COMPONENTS = "app/View/Components";

const USUAL_COMPONENT_LOCATIONS_OF_LIVEWIRE = ["views/components", "views/livewire"];

const EMOJI_OF_A_LIVEWIRE_FILE = "⚡";

const ENV_FILES = [".env", ".env.example"];

const NAME_OF_THE_ARGUMENT = String.raw`(?:[a-z_]+:\s*)?`;

const NAME_WITH_A_NAMESPACE = String.raw`[a-z0-9-]+::[a-z0-9._-]+`;

const NAME_WITH_OR_WITHOUT_A_NAMESPACE = String.raw`(?:[a-z0-9-]+::)?[a-z0-9._-]+`;

const NAME_OF_A_LIVEWIRE_COMPONENT = String.raw`(?:[a-z0-9-]+::)?[A-Za-z0-9._-]+`;

const CALLS_OF_ROUTE_THAT_TAKE_NO_NAME = String.raw`\$request->|request\(\)->|\$this->|Notification::`;

const CALLS_THAT_TAKE_A_ROUTE_NAME = [
    String.raw`(?<!${CALLS_OF_ROUTE_THAT_TAKE_NO_NAME})\broute`,
    String.raw`\b(?:to_route|routeIs|redirectRoute)`,
    String.raw`\bRoute::(?:has|is)`,
    String.raw`[sS]ignedRoute`,
];

const CALLS_OF_VIEW_THAT_TAKE_A_NAME = String.raw`(?<!Route::)\bview|(?<!Str::)\bmarkdown`;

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
        call: String.raw`(?:${CALLS_OF_VIEW_THAT_TAKE_A_NAME}|@include(?:If)?|@extends|#\[Layout|View::(?:make|exists))\(`,
        name: NAME_WITH_OR_WITHOUT_A_NAMESPACE,
    },
    {
        kind: "route",
        call: String.raw`(?:${CALLS_THAT_TAKE_A_ROUTE_NAME.join("|")})\(`,
        name: String.raw`[A-Za-z0-9_.-]+`,
    },
    {
        kind: "env",
        call: String.raw`(?:(?<!@)\benv|\bEnv::get(?:OrFail)?)\(`,
        name: String.raw`[A-Za-z_][A-Za-z0-9_]*`,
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
    "livewire-component": ["styles", "scripts", "script-config", "dynamic-component", "is"],
};

const KEY_OF_A_CONFIG_LINE = /^\s*["'](?<key>[^"']+)["']\s*=>/;

const COMPONENT_NAMESPACE_OF_LIVEWIRE =
    /["'](?<name>[a-z0-9-]+)["']\s*=>\s*resource_path\(\s*["'](?<folder>[^"']+)["']\s*\)/g;

const COMPONENT_LOCATION_OF_LIVEWIRE = /^\s*resource_path\(\s*["'](?<folder>[^"']+)["']\s*\)\s*,?\s*$/gm;

const answersByQuestion = new Map();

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
    const project = readProject(projectFolder);

    return findTargetsIn(project, foundName);
}

function findTargetsIn(project, foundName) {
    const findersByKind = {
        "view": findViewTargets,
        "livewire-component": findLivewireComponentTargets,
        "view-or-livewire-component": findViewOrLivewireComponentTargets,
        "blade-component": findBladeComponentTargets,
        "config": findConfigTargets,
        "route": findRouteTargets,
        "env": findEnvTargets,
    };

    const findTargetsOfTheKind = findersByKind[foundName.kind];

    return findTargetsOfTheKind(project, foundName.name);
}

function findViewTargets(project, viewName) {
    const viewFiles = findViewFiles(project, viewName);

    return makeTargetOfFirstExistingFile(viewFiles);
}

function findViewFiles(project, viewName) {
    const { namespace, relativePath } = splitName(viewName);
    const viewFolders = findViewFolders(project, namespace);

    return viewFolders.map((folder) => path.join(folder, `${relativePath}.blade.php`));
}

function findBladeComponentTargets(project, componentName) {
    const { namespace, relativePath } = splitName(componentName);
    const hasNoNamespace = namespace === null;
    const componentFolders = findViewFoldersOfBladeComponents(project, namespace);
    const lastName = path.basename(relativePath);
    const viewFiles = [];

    for (const folder of componentFolders) {
        viewFiles.push(path.join(folder, `${relativePath}.blade.php`));
        viewFiles.push(path.join(folder, relativePath, "index.blade.php"));
        viewFiles.push(path.join(folder, relativePath, `${lastName}.blade.php`));
    }

    const classPath = studlyPath(relativePath);
    const classFile = path.join(project.folder, CLASS_FOLDER_OF_BLADE_COMPONENTS, `${classPath}.php`);
    const classFiles = hasNoNamespace ? [classFile] : [];
    const classTargets = makeTargetOfFirstExistingFile(classFiles);
    const viewTargets = makeTargetOfFirstExistingFile(viewFiles);

    return [...classTargets, ...viewTargets];
}

function findViewFoldersOfBladeComponents(project, namespace) {
    if (namespace === null) {
        return [path.join(project.folder, "resources", "views", "components")];
    }

    return findViewFolders(project, namespace);
}

function findLivewireComponentTargets(project, componentName) {
    const { namespace, relativePath } = splitName(componentName);
    const classFiles = findClassFilesOfALivewireComponent(project, namespace, relativePath);
    const viewFiles = findViewFilesOfALivewireComponent(project, namespace, relativePath);

    return makeTargetOfFirstExistingFile([...classFiles, ...viewFiles]);
}

function findClassFilesOfALivewireComponent(project, namespace, relativePath) {
    const classPath = studlyPath(relativePath);
    const classFolders = findClassFoldersOfLivewire(project, namespace);

    return classFolders.map((folder) => path.join(folder, `${classPath}.php`));
}

function findClassFoldersOfLivewire(project, namespace) {
    if (namespace === null) {
        return CLASS_FOLDERS_OF_LIVEWIRE.map((folder) => path.join(project.folder, folder));
    }

    const subModuleFolder = project.subModuleFolders.get(namespace);

    if (subModuleFolder === undefined) {
        return [];
    }

    return [path.join(subModuleFolder, "Livewire", "Components")];
}

function findViewFilesOfALivewireComponent(project, namespace, relativePath) {
    const folders = findViewFoldersOfLivewire(project, namespace);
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

function findViewFoldersOfLivewire(project, namespace) {
    if (namespace === null) {
        return project.componentLocationFolders;
    }

    const componentNamespaceFolder = project.componentNamespaceFolders.get(namespace);

    if (componentNamespaceFolder === undefined) {
        return [];
    }

    return [componentNamespaceFolder];
}

function findViewOrLivewireComponentTargets(project, name) {
    const viewTargets = findViewTargets(project, name);
    const livewireComponentTargets = findLivewireComponentTargets(project, name);

    return [...viewTargets, ...livewireComponentTargets];
}

function findConfigTargets(project, configKey) {
    const [fileName, ...keys] = configKey.split(".");
    const configFiles = findConfigFiles(project.folder, fileName);
    const targets = [];

    for (const configFile of configFiles) {
        const text = fs.readFileSync(configFile, "utf8");
        const line = findLineOfKeys(text, keys);

        targets.push({ filePath: configFile, line });
    }

    return targets;
}

function findConfigFiles(projectFolder, fileName) {
    const configFolders = findFoldersOfTheProjectAndItsModules(projectFolder, "config", "Config");
    const configFiles = configFolders.map((configFolder) => path.join(configFolder, `${fileName}.php`));

    return configFiles.filter((configFile) => fs.existsSync(configFile));
}

function findFoldersOfTheProjectAndItsModules(projectFolder, nameInTheProject, nameInAModule) {
    const modulesFolder = path.join(projectFolder, "app-modules");
    const moduleNames = findNamesOfFoldersIn(modulesFolder);
    const folders = [path.join(projectFolder, nameInTheProject)];

    for (const moduleName of moduleNames) {
        folders.push(path.join(modulesFolder, moduleName, nameInAModule));
    }

    return folders;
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

function findRouteTargets(project, routeName) {
    const routeFiles = findRouteFiles(project.folder);
    const targets = [];

    for (const routeFile of routeFiles) {
        const routesOfTheFile = askTheSourceOf(routeFile, routes.findRoutesIn);
        const routesWithTheName = routesOfTheFile.filter((route) => route.name === routeName);

        for (const route of routesWithTheName) {
            targets.push({ filePath: routeFile, line: route.line });
        }
    }

    return targets;
}

function findRouteFiles(projectFolder) {
    const routeFolders = findFoldersOfTheProjectAndItsModules(projectFolder, "routes", "Routes");
    const routeFiles = [];

    for (const routeFolder of routeFolders) {
        const files = findFilesIn(routeFolder);
        const phpFiles = files.filter((file) => file.endsWith(".php"));

        for (const phpFile of phpFiles) {
            routeFiles.push(path.join(routeFolder, phpFile));
        }
    }

    return routeFiles;
}

function findEnvTargets(project, envKey) {
    const envFiles = findEnvFiles(project.folder);

    for (const envFile of envFiles) {
        const keysOfTheFile = askTheSourceOf(envFile, env.findKeysIn);
        const linesOfTheKey = findLinesOfAnEnvKey(keysOfTheFile, envKey);
        const fileHasTheKey = linesOfTheKey.length > 0;

        if (fileHasTheKey) {
            return linesOfTheKey.map((line) => ({ filePath: envFile, line }));
        }
    }

    return [];
}

function findLinesOfAnEnvKey(keysOfTheFile, envKey) {
    const placesOfTheKey = keysOfTheFile.filter((found) => found.key === envKey);
    const placesThatSetTheKey = placesOfTheKey.filter((found) => found.isSet);
    const keyIsSet = placesThatSetTheKey.length > 0;
    const placesToOpen = keyIsSet ? placesThatSetTheKey : placesOfTheKey;

    return placesToOpen.map((found) => found.line);
}

function findEnvFiles(projectFolder) {
    const envFiles = ENV_FILES.map((fileName) => path.join(projectFolder, fileName));

    return envFiles.filter((envFile) => fs.existsSync(envFile));
}

function findViewFolders(project, namespace) {
    if (namespace === null) {
        return [path.join(project.folder, "resources", "views")];
    }

    const subModuleFolder = project.subModuleFolders.get(namespace);

    if (subModuleFolder !== undefined) {
        return VIEW_FOLDERS_OF_A_SUB_MODULE.map((viewFolder) =>
            path.join(subModuleFolder, "resources", "views", viewFolder),
        );
    }

    const folderOfPublishedViews = findFolderOfPublishedViews(project);

    if (namespace === "mail") {
        return [
            path.join(folderOfPublishedViews, "mail", "html"),
            path.join(project.folder, "vendor/laravel/framework/src/Illuminate/Mail/resources/views/html"),
        ];
    }

    const componentNamespaceFolder = project.componentNamespaceFolders.get(namespace);

    if (componentNamespaceFolder !== undefined) {
        return [componentNamespaceFolder];
    }

    return [path.join(folderOfPublishedViews, namespace)];
}

function findFolderOfPublishedViews(project) {
    return path.join(project.folder, "resources", "views", "vendor");
}

function readProject(projectFolder) {
    const livewireConfig = readLivewireConfig(projectFolder);

    return {
        folder: projectFolder,
        subModuleFolders: findSubModuleFolders(projectFolder),
        componentNamespaceFolders: findComponentNamespaceFolders(projectFolder, livewireConfig),
        componentLocationFolders: findComponentLocationFolders(projectFolder, livewireConfig),
    };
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

function findFilesIn(folder) {
    if (!fs.existsSync(folder)) {
        return [];
    }

    return findFilesInside(folder, "");
}

function findFilesInside(folder, folderInside) {
    const folderToRead = path.join(folder, folderInside);
    const entries = fs.readdirSync(folderToRead, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
        const relativePath = path.posix.join(folderInside, entry.name);

        if (entry.isDirectory()) {
            const filesOfTheFolder = findFilesInside(folder, relativePath);

            files.push(...filesOfTheFolder);

            continue;
        }

        files.push(relativePath);
    }

    return files;
}

function askTheSourceOf(filePath, question) {
    const answersBySourceFile = findAnswersTo(question);
    const stateOfTheFile = fs.statSync(filePath);
    const changedAt = stateOfTheFile.mtimeMs;
    const size = stateOfTheFile.size;
    const keptAnswer = answersBySourceFile.get(filePath);
    const fileIsUnchanged = keptAnswer?.changedAt === changedAt && keptAnswer?.size === size;

    if (fileIsUnchanged) {
        return keptAnswer.answer;
    }

    const source = fs.readFileSync(filePath, "utf8");
    const answer = question(source);

    answersBySourceFile.set(filePath, { changedAt, size, answer });

    return answer;
}

function findAnswersTo(question) {
    const keptAnswers = answersByQuestion.get(question);

    if (keptAnswers !== undefined) {
        return keptAnswers;
    }

    const answersBySourceFile = new Map();

    answersByQuestion.set(question, answersBySourceFile);

    return answersBySourceFile;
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

module.exports = {
    CALLS_THAT_TAKE_A_NAME,
    CLASS_FOLDER_OF_BLADE_COMPONENTS,
    EMOJI_OF_A_LIVEWIRE_FILE,
    KEY_OF_A_CONFIG_LINE,
    NAME_OF_THE_ARGUMENT,
    askTheSourceOf,
    findClassFoldersOfLivewire,
    findEnvFiles,
    findFilesIn,
    findFolderOfPublishedViews,
    findFoldersOfTheProjectAndItsModules,
    findIndentOf,
    findNameAt,
    findNamesOfFoldersIn,
    findNamesOn,
    findProjectFolder,
    findRouteFiles,
    findTargets,
    findTargetsIn,
    findViewFiles,
    findViewFolders,
    findViewFoldersOfBladeComponents,
    findViewFoldersOfLivewire,
    kebabCase,
    readProject,
    studlyCase,
};
