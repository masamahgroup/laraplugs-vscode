"use strict";

const fs = require("node:fs");
const path = require("node:path");

const finder = require("./finder");
const classesOfPhp = require("./php-classes.json");

const FOLDERS_OF_CLASSES = "vendor/composer/autoload_psr4.php";

const FILES_OF_CLASSES = "vendor/composer/autoload_classmap.php";

const ENDING_OF_A_PHP_FILE = ".php";

const PLACE_OF_A_CLASS_OF_PHP = "PHP";

const FOLDER_OF_LARAVEL = "vendor/laravel/framework/";

const FOLDER_OF_PACKAGES = "vendor/";

const PART_OF_A_NAME = String.raw`[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*`;

const NAME_ON_A_LINE = new RegExp(String.raw`(?<before>\$|->|::)?(?<name>\\?${PART_OF_A_NAME}(?:\\${PART_OF_A_NAME})*)`, "g");

const LINE_OF_A_FOLDER_OF_CLASSES = /^\s*'(?<namespace>[^']*)' => array\((?<folders>.*)\),$/gm;

const LINE_OF_A_FILE_OF_CLASSES = /^\s*'(?<name>[^']+)' => (?<file>.+),$/gm;

const PLACE_IN_THE_LISTS_OF_COMPOSER = /\$(?<start>vendorDir|baseDir) \. '(?<rest>[^']*)'/g;

const FOLDERS_IN_THE_LISTS_OF_COMPOSER = { baseDir: "", vendorDir: "vendor" };

const START_OF_A_CLASS = String.raw`^(?:(?:abstract|final|readonly)\s+)*(?:class|interface|trait|enum)\s+`;

const FIRST_CLASS_OF_A_FILE = new RegExp(START_OF_A_CLASS, "m");

const NAMESPACE_LINE = /^(?:<\?php\s+)?namespace\s+(?<namespace>[^\s;{]+)\s*[;{]/m;

const DECLARE_LINE = /^(?:<\?php\s+)?declare\s*\([^)]*\)\s*;/m;

const FIRST_LINE_OF_PHP = /^<\?php/m;

const USE_LINE = /^use\s+(?!function\s|const\s)(?<names>[^;]+);/gm;

const GROUP_OF_NAMES = /^(?<namespace>[^{]*)\{(?<names>[^}]*)\}$/;

const NAME_WITH_ANOTHER_NAME = /^(?<name>\S+)\s+as\s+(?<otherName>\S+)$/i;

function findClassNameAt(lineText, character) {
    const namesOnTheLine = [...lineText.matchAll(NAME_ON_A_LINE)];

    const match = namesOnTheLine.find((nameOnTheLine) => {
        const end = nameOnTheLine.index + nameOnTheLine[0].length;
        const start = end - nameOnTheLine.groups.name.length;

        return start <= character && character <= end;
    });

    const name = match?.groups.name;
    const isNoClass = name === undefined || match.groups.before !== undefined;
    const hasItsNamespace = name?.includes("\\");

    return isNoClass || hasItsNamespace ? null : name;
}

function findClassesNamed(projectFolder, className) {
    const classesOfTheProject = findClassesInTheFoldersOfComposer(projectFolder, className);
    const classesOfPackages = findClassesInTheFilesOfComposer(projectFolder, className);
    const classesByName = new Map();

    for (const foundClass of [...classesOfTheProject, ...classesOfPackages]) {
        classesByName.set(foundClass.name, foundClass);
    }

    for (const name of classesOfPhp) {
        const hasTheName = findLastPartOf(name) === className;

        if (hasTheName) {
            classesByName.set(name, { name, place: PLACE_OF_A_CLASS_OF_PHP });
        }
    }

    const foundClasses = [...classesByName.values()];

    return foundClasses.sort(compareClasses);
}

function compareClasses(oneClass, otherClass) {
    const rankOfOneClass = findRankOf(oneClass);
    const rankOfOtherClass = findRankOf(otherClass);

    return rankOfOneClass - rankOfOtherClass || compareNames(oneClass.name, otherClass.name);
}

function findRankOf(foundClass) {
    const placesInTheirOrder = [PLACE_OF_A_CLASS_OF_PHP, FOLDER_OF_LARAVEL, FOLDER_OF_PACKAGES];

    return placesInTheirOrder.findIndex((place) => foundClass.place.startsWith(place));
}

function compareNames(oneName, otherName) {
    const oneNameInSmallLetters = oneName.toLowerCase();
    const otherNameInSmallLetters = otherName.toLowerCase();

    if (oneNameInSmallLetters === otherNameInSmallLetters) {
        return 0;
    }

    return oneNameInSmallLetters < otherNameInSmallLetters ? -1 : 1;
}

function findClassesInTheFoldersOfComposer(projectFolder, className) {
    const foldersOfClasses = askComposer(projectFolder, FOLDERS_OF_CLASSES, readFoldersOfClasses);
    const nameOfTheFile = `${className}${ENDING_OF_A_PHP_FILE}`;
    const foundClasses = [];

    for (const folderOfClasses of foldersOfClasses) {
        const folder = path.join(projectFolder, folderOfClasses.place);
        const files = finder.findFilesIn(folder);
        const filesWithTheName = files.filter((file) => path.posix.basename(file) === nameOfTheFile);

        for (const file of filesWithTheName) {
            const pathOfTheClass = file.slice(0, -ENDING_OF_A_PHP_FILE.length);
            const name = `${folderOfClasses.namespace}${pathOfTheClass.split("/").join("\\")}`;
            const place = path.posix.join(folderOfClasses.place, file);
            const isTheClass = checkIfFileHoldsTheClass(projectFolder, place, name);

            if (isTheClass) {
                foundClasses.push({ name, place });
            }
        }
    }

    return foundClasses;
}

function findClassesInTheFilesOfComposer(projectFolder, className) {
    const placesByClass = askComposer(projectFolder, FILES_OF_CLASSES, readFilesOfClasses);
    const classesWithTheName = placesByClass.filter((foundClass) => findLastPartOf(foundClass.name) === className);

    return classesWithTheName.filter((foundClass) => {
        const filePath = path.join(projectFolder, foundClass.place);

        return fs.existsSync(filePath);
    });
}

function askComposer(projectFolder, list, question) {
    const listFile = path.join(projectFolder, list);

    if (!fs.existsSync(listFile)) {
        return [];
    }

    return finder.askTheSourceOf(listFile, question);
}

function readFoldersOfClasses(source) {
    const lines = [...source.matchAll(LINE_OF_A_FOLDER_OF_CLASSES)];

    return lines.flatMap((line) => {
        const namespace = readNameInTheListsOfComposer(line.groups.namespace);
        const places = readPlacesIn(line.groups.folders);

        return places.map((place) => ({ namespace, place }));
    });
}

function readFilesOfClasses(source) {
    const lines = [...source.matchAll(LINE_OF_A_FILE_OF_CLASSES)];

    return lines.flatMap((line) => {
        const name = readNameInTheListsOfComposer(line.groups.name);
        const places = readPlacesIn(line.groups.file);

        return places.map((place) => ({ name, place }));
    });
}

function readNameInTheListsOfComposer(name) {
    return name.replaceAll("\\\\", "\\");
}

function readPlacesIn(text) {
    const places = [...text.matchAll(PLACE_IN_THE_LISTS_OF_COMPOSER)];

    return places.map((place) => {
        const startOfThePlace = FOLDERS_IN_THE_LISTS_OF_COMPOSER[place.groups.start];
        const wholePlace = `${startOfThePlace}${place.groups.rest}`;

        return wholePlace.replace(/^\//, "");
    });
}

function checkIfFileHoldsTheClass(projectFolder, place, name) {
    const filePath = path.join(projectFolder, place);
    const source = fs.readFileSync(filePath, "utf8");
    const className = findLastPartOf(name);
    const namespaceOfTheFile = findNamespaceOf(source);
    const nameInTheFile = namespaceOfTheFile === null ? className : `${namespaceOfTheFile}\\${className}`;

    return nameInTheFile === name && checkIfSourceDeclares(source, className);
}

function checkIfSourceDeclares(source, className) {
    const startOfTheClass = new RegExp(String.raw`${START_OF_A_CLASS}${className}(?![\w\u0080-\uffff])`, "m");

    return startOfTheClass.test(source);
}

function findNamespaceOf(source) {
    const match = source.match(NAMESPACE_LINE);

    return match?.groups.namespace ?? null;
}

function findNamespaceOfAClass(name) {
    const endOfTheNamespace = name.lastIndexOf("\\");

    return endOfTheNamespace === -1 ? null : name.slice(0, endOfTheNamespace);
}

function findLastPartOf(name) {
    const parts = name.split("\\");

    return parts.at(-1);
}

function findImportedClass(source, className) {
    const useLines = findUseLinesOf(source);
    const imports = useLines.flatMap((useLine) => readImportsOf(useLine.names));
    const importOfTheName = imports.find((oneImport) => oneImport.shortName === className);

    return importOfTheName?.name ?? null;
}

function findUseLinesOf(source) {
    const firstClass = source.match(FIRST_CLASS_OF_A_FILE);
    const sourceBeforeTheClass = firstClass === null ? source : source.slice(0, firstClass.index);
    const useLines = [...sourceBeforeTheClass.matchAll(USE_LINE)];

    return useLines.map((useLine) => {
        const firstLine = countLinesBefore(source, useLine.index);
        const lastLine = countLinesBefore(source, useLine.index + useLine[0].length);

        return { names: useLine.groups.names, firstLine, lastLine };
    });
}

function readImportsOf(names) {
    const group = names.trim().match(GROUP_OF_NAMES);
    const namespaceOfTheGroup = group?.groups.namespace ?? "";
    const namesOfTheLine = (group?.groups.names ?? names).split(",");
    const writtenNames = namesOfTheLine.map((name) => name.trim()).filter((name) => name !== "");

    return writtenNames.map((writtenName) => {
        const nameWithAnotherName = writtenName.match(NAME_WITH_ANOTHER_NAME);
        const nameInTheLine = nameWithAnotherName?.groups.name ?? writtenName;
        const name = `${namespaceOfTheGroup}${nameInTheLine}`.replace(/^\\/, "");
        const shortName = nameWithAnotherName?.groups.otherName ?? findLastPartOf(name);

        return { name, shortName };
    });
}

function countLinesBefore(source, index) {
    const sourceBefore = source.slice(0, index);

    return sourceBefore.split("\n").length - 1;
}

function findClassesThatNeedAUseLine(source, className, foundClasses) {
    const fileHoldsTheClass = checkIfSourceDeclares(source, className);

    if (fileHoldsTheClass) {
        return [];
    }

    const namespaceOfTheFile = findNamespaceOf(source);

    return foundClasses.filter((foundClass) => findNamespaceOfAClass(foundClass.name) !== namespaceOfTheFile);
}

function makeUseLine(source, name) {
    const useLines = findUseLinesOf(source);
    const useLine = `use ${name};\n`;

    const lineToStandBefore = useLines.find((otherLine) => {
        const [firstImport] = readImportsOf(otherLine.names);

        return compareNames(firstImport.name, name) > 0;
    });

    if (lineToStandBefore !== undefined) {
        return { line: lineToStandBefore.firstLine, text: useLine };
    }

    const lastUseLine = useLines.at(-1);

    if (lastUseLine !== undefined) {
        return { line: lastUseLine.lastLine + 1, text: useLine };
    }

    return makeFirstUseLine(source, useLine);
}

function makeFirstUseLine(source, useLine) {
    const lineToStandAfter =
        source.match(NAMESPACE_LINE) ?? source.match(DECLARE_LINE) ?? source.match(FIRST_LINE_OF_PHP);

    if (lineToStandAfter === null) {
        return null;
    }

    const endOfTheLine = lineToStandAfter.index + lineToStandAfter[0].length;
    const line = countLinesBefore(source, endOfTheLine) + 1;
    const lines = source.split(/\r?\n/);
    const lineIsFollowedByAnEmptyOne = lines[line]?.trim() === "";
    const emptyLineAfterwards = lineIsFollowedByAnEmptyOne ? "" : "\n";

    return { line, text: `\n${useLine}${emptyLineAfterwards}` };
}

module.exports = {
    findClassNameAt,
    findClassesNamed,
    findClassesThatNeedAUseLine,
    findImportedClass,
    makeUseLine,
};
