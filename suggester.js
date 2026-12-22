"use strict";

const fs = require("node:fs");
const path = require("node:path");

const finder = require("./finder");
const routes = require("./routes");

const BLADE_ENDING = ".blade.php";

const PHP_ENDING = ".php";

const FILES_WITH_ENV_KEYS = [".env", ".env.example"];

const CHARACTERS_OF_A_NAME = String.raw`[\w.:-]*`;

const REST_OF_A_NAME = new RegExp(`^${CHARACTERS_OF_A_NAME}`);

const CALLS_OF_ROUTE_THAT_TAKE_NO_NAME = String.raw`\$request->|request\(\)->|\$this->|Notification::`;

const CALLS_THAT_TAKE_A_ROUTE_NAME = [
    String.raw`(?<!${CALLS_OF_ROUTE_THAT_TAKE_NO_NAME})\broute`,
    String.raw`\b(?:to_route|routeIs|redirectRoute)`,
    String.raw`\bRoute::(?:has|is)`,
    String.raw`[sS]ignedRoute`,
];

const CALLS_THAT_TAKE_A_NAME = [
    ...finder.CALLS_THAT_TAKE_A_NAME,
    {
        kind: "route",
        call: String.raw`(?:${CALLS_THAT_TAKE_A_ROUTE_NAME.join("|")})\(`,
    },
    {
        kind: "env",
        call: String.raw`(?:\benv|\bEnv::get)\(`,
    },
];

const PLACES_OF_CALLS = CALLS_THAT_TAKE_A_NAME.map((callWithAName) => {
    const startOfTheName = String.raw`\s*${finder.NAME_OF_THE_ARGUMENT}["'](?<typed>${CHARACTERS_OF_A_NAME})$`;

    return {
        kind: callWithAName.kind,
        nameInTheCall: new RegExp(`${callWithAName.call}${startOfTheName}`),
        callLeftOpen: new RegExp(String.raw`${callWithAName.call}\s*$`),
        nameOnTheNextLine: new RegExp(`^${startOfTheName}`),
    };
});

const PLACES_OF_TAGS = [
    {
        kind: "livewire-component",
        expression: new RegExp(`<livewire:(?<typed>${CHARACTERS_OF_A_NAME})$`),
    },
    {
        kind: "blade-component",
        expression: new RegExp(`</?x-(?<typed>${CHARACTERS_OF_A_NAME})$`),
    },
];

const OTHER_PLACES = [
    {
        kind: "livewire-component",
        expression: new RegExp(`["']component["']\\s*=>\\s*["'](?<typed>${CHARACTERS_OF_A_NAME})$`),
    },
    {
        kind: "view-or-livewire-component",
        expression: /["'](?<typed>[a-z0-9-]+::[\w.-]*)$/,
    },
];

const CLASS_THAT_EXTENDS_ANOTHER = /^(?:final\s+)?class\s+\w+\s+extends\s+(?<parentClass>[\w\\]+)/m;

const SOURCE_OF_A_SINGLE_FILE_COMPONENT = /<\?php[\s\S]*?\bnew\s+(?:#\[[^\]]*\]\s*)*class\b/;

const FILE_OF_A_MULTI_FILE_COMPONENT = new RegExp(
    String.raw`^(?<folderInside>(?:.*/)?)${finder.EMOJI_OF_A_LIVEWIRE_FILE}?(?<name>[^/]+)/\k<name>\.php$`,
    "u",
);

const FILE_OF_A_SINGLE_FILE_COMPONENT = new RegExp(
    String.raw`^(?<folderInside>(?:.*/)?)${finder.EMOJI_OF_A_LIVEWIRE_FILE}(?<name>[^/]+)\.blade\.php$`,
    "u",
);

const LINE_LEFT_OPEN = /[[(]\s*$/;

const KEY_OF_AN_ENV_LINE = /^\s*(?:#\s*)?(?:export\s+)?(?<key>[A-Za-z_][A-Za-z0-9_]*)=/gm;

const answersBySourceFile = new Map();

function findPlaceAt(lineText, character, lineTextBefore = "") {
    const textBeforeTheCursor = lineText.slice(0, character);
    const textAfterTheCursor = lineText.slice(character);
    const places = findPlacesAfter(lineTextBefore);

    for (const place of places) {
        const match = textBeforeTheCursor.match(place.expression);

        if (match === null) {
            continue;
        }

        const restOfTheName = textAfterTheCursor.match(REST_OF_A_NAME)[0];
        const start = character - match.groups.typed.length;
        const end = character + restOfTheName.length;

        return { kind: place.kind, start, end };
    }

    return null;
}

function findPlacesAfter(lineTextBefore) {
    const places = [...PLACES_OF_TAGS];

    for (const placeOfCall of PLACES_OF_CALLS) {
        places.push({ kind: placeOfCall.kind, expression: placeOfCall.nameInTheCall });

        if (placeOfCall.callLeftOpen.test(lineTextBefore)) {
            places.push({ kind: placeOfCall.kind, expression: placeOfCall.nameOnTheNextLine });
        }
    }

    places.push(...OTHER_PLACES);

    return places;
}

function findSuggestions(projectFolder, kind) {
    const findersByKind = {
        "view": findViewSuggestions,
        "livewire-component": findLivewireComponentSuggestions,
        "view-or-livewire-component": findViewOrLivewireComponentSuggestions,
        "blade-component": findBladeComponentSuggestions,
        "config": findConfigSuggestions,
        "route": findRouteSuggestions,
        "env": findEnvSuggestions,
    };

    const findSuggestionsOfTheKind = findersByKind[kind];
    const suggestions = findSuggestionsOfTheKind(projectFolder);

    return keepFirstOfEachName(suggestions);
}

function keepFirstOfEachName(suggestions) {
    const suggestionsByName = new Map();

    for (const suggestion of suggestions) {
        if (suggestionsByName.has(suggestion.name)) {
            continue;
        }

        suggestionsByName.set(suggestion.name, suggestion);
    }

    return [...suggestionsByName.values()];
}

function findViewSuggestions(projectFolder) {
    const project = finder.readProject(projectFolder);
    const namespacesOfViews = findNamespacesOfViews(project);
    const namespaces = [null, ...namespacesOfViews];
    const suggestions = [];

    for (const namespace of namespaces) {
        const viewFolders = finder.findViewFolders(project, namespace);

        for (const viewFolder of viewFolders) {
            const viewsOfTheFolder = findViewsIn(project, namespace, viewFolder);

            suggestions.push(...viewsOfTheFolder);
        }
    }

    return suggestions;
}

function findNamespacesOfViews(project) {
    const folderOfPublishedViews = finder.findFolderOfPublishedViews(project);
    const namespacesOfPublishedViews = finder.findNamesOfFoldersIn(folderOfPublishedViews);

    const namespaces = new Set([
        ...project.subModuleFolders.keys(),
        "mail",
        ...project.componentNamespaceFolders.keys(),
        ...namespacesOfPublishedViews,
    ]);

    return [...namespaces];
}

function findViewsIn(project, namespace, viewFolder) {
    const files = findFilesIn(viewFolder);
    const viewFiles = files.filter((file) => checkIfFileIsAView(file, namespace));

    return viewFiles.map((viewFile) => {
        const viewName = makeDottedName(viewFile, BLADE_ENDING);
        const filePath = path.join(viewFolder, viewFile);

        return makeSuggestion(project.folder, "view", namespace, viewName, filePath);
    });
}

function checkIfFileIsAView(file, namespace) {
    const isABladeFileWithoutTheEmoji = checkIfFileIsABladeFileWithoutTheEmoji(file);
    const isAPublishedView = namespace === null && file.startsWith("vendor/");

    return isABladeFileWithoutTheEmoji && !isAPublishedView;
}

function checkIfFileIsABladeFileWithoutTheEmoji(file) {
    const isABladeFile = file.endsWith(BLADE_ENDING);
    const hasTheEmoji = file.includes(finder.EMOJI_OF_A_LIVEWIRE_FILE);

    return isABladeFile && !hasTheEmoji;
}

function findBladeComponentSuggestions(projectFolder) {
    const project = finder.readProject(projectFolder);
    const namespaces = [null, "mail", ...project.componentNamespaceFolders.keys()];
    const suggestions = findClassesOfBladeComponents(project);

    for (const namespace of namespaces) {
        const viewFolders = finder.findViewFoldersOfBladeComponents(project, namespace);

        for (const viewFolder of viewFolders) {
            const viewsOfTheFolder = findViewsOfBladeComponentsIn(project, namespace, viewFolder);

            suggestions.push(...viewsOfTheFolder);
        }
    }

    return suggestions;
}

function findClassesOfBladeComponents(project) {
    const classFolder = path.join(project.folder, finder.CLASS_FOLDER_OF_BLADE_COMPONENTS);
    const files = findFilesIn(classFolder);
    const classFiles = files.filter((file) => file.endsWith(PHP_ENDING));

    return classFiles.map((classFile) => {
        const componentName = makeNameOfAClass(classFile);
        const filePath = path.join(classFolder, classFile);

        return makeSuggestion(project.folder, "blade-component", null, componentName, filePath);
    });
}

function findViewsOfBladeComponentsIn(project, namespace, viewFolder) {
    const files = findFilesIn(viewFolder);
    const viewFiles = files.filter(checkIfFileIsABladeFileWithoutTheEmoji);

    return viewFiles.map((viewFile) => {
        const componentName = makeNameOfABladeComponent(viewFile);
        const filePath = path.join(viewFolder, viewFile);

        return makeSuggestion(project.folder, "blade-component", namespace, componentName, filePath);
    });
}

function makeNameOfABladeComponent(viewFile) {
    const dottedName = makeDottedName(viewFile, BLADE_ENDING);
    const parts = dottedName.split(".");
    const lastPart = parts.at(-1);
    const partBeforeTheLast = parts.at(-2);
    const hasAFolder = parts.length > 1;
    const lastPartNamesTheFolder = lastPart === "index" || lastPart === partBeforeTheLast;

    if (hasAFolder && lastPartNamesTheFolder) {
        parts.pop();
    }

    return parts.join(".");
}

function findLivewireComponentSuggestions(projectFolder) {
    const project = finder.readProject(projectFolder);
    const namespaces = [null, ...project.subModuleFolders.keys(), ...project.componentNamespaceFolders.keys()];
    const suggestions = [];

    for (const namespace of namespaces) {
        const classFolders = finder.findClassFoldersOfLivewire(project, namespace);
        const viewFolders = finder.findViewFoldersOfLivewire(project, namespace);

        for (const classFolder of classFolders) {
            const classesOfTheFolder = findClassesOfLivewireComponentsIn(project, namespace, classFolder);

            suggestions.push(...classesOfTheFolder);
        }

        for (const viewFolder of viewFolders) {
            const filesOfTheFolder = findFilesOfLivewireComponentsIn(project, namespace, viewFolder);

            suggestions.push(...filesOfTheFolder);
        }
    }

    return suggestions;
}

function findClassesOfLivewireComponentsIn(project, namespace, classFolder) {
    const files = findFilesIn(classFolder);
    const classFiles = files.filter((file) => file.endsWith(PHP_ENDING));
    const suggestions = [];

    for (const classFile of classFiles) {
        const filePath = path.join(classFolder, classFile);
        const isALivewireComponent = askTheSourceOf(filePath, checkIfSourceIsALivewireComponent);

        if (!isALivewireComponent) {
            continue;
        }

        const componentName = makeNameOfAClass(classFile);
        const suggestion = makeSuggestion(project.folder, "livewire-component", namespace, componentName, filePath);

        suggestions.push(suggestion);
    }

    return suggestions;
}

function checkIfSourceIsALivewireComponent(source) {
    const parentClass = source.match(CLASS_THAT_EXTENDS_ANOTHER)?.groups.parentClass ?? null;

    if (parentClass === null) {
        return false;
    }

    const extendsAForm = parentClass.endsWith("Form");

    return !extendsAForm;
}

function findFilesOfLivewireComponentsIn(project, namespace, viewFolder) {
    const files = findFilesIn(viewFolder);
    const namesOfTheFiles = new Set(files);
    const suggestions = [];

    for (const file of files) {
        const pathOfTheComponent = findPathOfALivewireComponent(viewFolder, file, namesOfTheFiles);

        if (pathOfTheComponent === null) {
            continue;
        }

        const componentName = pathOfTheComponent.split("/").join(".");
        const filePath = path.join(viewFolder, file);
        const suggestion = makeSuggestion(project.folder, "livewire-component", namespace, componentName, filePath);

        suggestions.push(suggestion);
    }

    return suggestions;
}

function findPathOfALivewireComponent(viewFolder, file, namesOfTheFiles) {
    const multiFileComponent = file.match(FILE_OF_A_MULTI_FILE_COMPONENT);

    if (multiFileComponent !== null) {
        const viewOfTheComponent = `${file.slice(0, -PHP_ENDING.length)}${BLADE_ENDING}`;
        const hasItsView = namesOfTheFiles.has(viewOfTheComponent);

        return hasItsView ? `${multiFileComponent.groups.folderInside}${multiFileComponent.groups.name}` : null;
    }

    const singleFileComponent = file.match(FILE_OF_A_SINGLE_FILE_COMPONENT);

    if (singleFileComponent !== null) {
        return `${singleFileComponent.groups.folderInside}${singleFileComponent.groups.name}`;
    }

    if (!checkIfFileIsABladeFileWithoutTheEmoji(file)) {
        return null;
    }

    const filePath = path.join(viewFolder, file);
    const isASingleFileComponent = askTheSourceOf(filePath, checkIfSourceIsASingleFileComponent);

    return isASingleFileComponent ? file.slice(0, -BLADE_ENDING.length) : null;
}

function checkIfSourceIsASingleFileComponent(source) {
    return SOURCE_OF_A_SINGLE_FILE_COMPONENT.test(source);
}

function findViewOrLivewireComponentSuggestions(projectFolder) {
    const views = findViewSuggestions(projectFolder);
    const livewireComponents = findLivewireComponentSuggestions(projectFolder);

    return [...views, ...livewireComponents];
}

function findConfigSuggestions(projectFolder) {
    const configFolders = finder.findFoldersOfTheProjectAndItsModules(projectFolder, "config", "Config");
    const suggestions = [];

    for (const configFolder of configFolders) {
        const fileNames = findNamesOfFilesDirectlyIn(configFolder, PHP_ENDING);

        for (const fileName of fileNames) {
            const filePath = path.join(configFolder, `${fileName}${PHP_ENDING}`);
            const keys = askTheSourceOf(filePath, findKeysOfConfig);
            const keysWithTheFileName = keys.map((key) => `${fileName}.${key}`);
            const namesOfTheFile = [fileName, ...keysWithTheFileName];

            for (const name of namesOfTheFile) {
                const suggestion = makeSuggestion(projectFolder, "config", null, name, filePath);

                suggestions.push(suggestion);
            }
        }
    }

    return suggestions;
}

function findKeysOfConfig(text) {
    const lines = text.split(/\r?\n/);
    const openBlocks = [];
    const keys = [];

    for (const line of lines) {
        const lineIsBlank = line.trim() === "";

        if (lineIsBlank) {
            continue;
        }

        const indentOfLine = finder.findIndentOf(line);
        const key = line.match(finder.KEY_OF_A_CONFIG_LINE)?.groups.key ?? null;
        const opensAListWithoutAKey = key === null && indentOfLine > 0 && LINE_LEFT_OPEN.test(line);

        closeBlocksUpTo(openBlocks, indentOfLine);

        if (key !== null || opensAListWithoutAKey) {
            openBlocks.push({ key, indent: indentOfLine });
        }

        const keysOfTheOpenBlocks = openBlocks.map((block) => block.key);
        const everyBlockHasAKey = !keysOfTheOpenBlocks.includes(null);

        if (key !== null && everyBlockHasAKey) {
            keys.push(keysOfTheOpenBlocks.join("."));
        }
    }

    return keys;
}

function closeBlocksUpTo(openBlocks, indentOfLine) {
    while (openBlocks.length > 0 && openBlocks.at(-1).indent >= indentOfLine) {
        openBlocks.pop();
    }
}

function findRouteSuggestions(projectFolder) {
    const routeFolders = finder.findFoldersOfTheProjectAndItsModules(projectFolder, "routes", "Routes");
    const suggestions = [];

    for (const routeFolder of routeFolders) {
        const files = findFilesIn(routeFolder);
        const routeFiles = files.filter((file) => file.endsWith(PHP_ENDING));

        for (const routeFile of routeFiles) {
            const filePath = path.join(routeFolder, routeFile);
            const routeNames = askTheSourceOf(filePath, routes.findRouteNamesIn);

            for (const routeName of routeNames) {
                const suggestion = makeSuggestion(projectFolder, "route", null, routeName, filePath);

                suggestions.push(suggestion);
            }
        }
    }

    return suggestions;
}

function findEnvSuggestions(projectFolder) {
    const suggestions = [];

    for (const fileName of FILES_WITH_ENV_KEYS) {
        const filePath = path.join(projectFolder, fileName);

        if (!fs.existsSync(filePath)) {
            continue;
        }

        const text = fs.readFileSync(filePath, "utf8");
        const matches = text.matchAll(KEY_OF_AN_ENV_LINE);

        for (const match of matches) {
            const suggestion = makeSuggestion(projectFolder, "env", null, match.groups.key, filePath);

            suggestions.push(suggestion);
        }
    }

    return suggestions;
}

function askTheSourceOf(filePath, question) {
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

function makeSuggestion(projectFolder, kind, namespace, nameInTheNamespace, filePath) {
    const name = namespace === null ? nameInTheNamespace : `${namespace}::${nameInTheNamespace}`;
    const relativePath = path.relative(projectFolder, filePath);
    const detail = relativePath.split(path.sep).join("/");

    return { kind, name, detail };
}

function makeDottedName(file, ending) {
    const withoutEnding = file.slice(0, -ending.length);

    return withoutEnding.split("/").join(".");
}

function makeNameOfAClass(classFile) {
    const withoutEnding = classFile.slice(0, -PHP_ENDING.length);
    const parts = withoutEnding.split("/");
    const partsInKebabCase = parts.map(finder.kebabCase);

    return partsInKebabCase.join(".");
}

function findNamesOfFilesDirectlyIn(folder, ending) {
    if (!fs.existsSync(folder)) {
        return [];
    }

    const namesOfEntries = fs.readdirSync(folder);
    const namesOfFiles = namesOfEntries.filter((name) => name.endsWith(ending));

    return namesOfFiles.map((name) => name.slice(0, -ending.length));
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

module.exports = { findPlaceAt, findSuggestions };
