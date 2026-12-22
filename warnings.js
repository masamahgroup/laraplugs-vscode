"use strict";

const path = require("node:path");

const finder = require("./finder");

const FOLDERS_WITHOUT_WARNINGS = ["vendor", "tests"];

const MESSAGES_BY_KIND = {
    "view": "No view file was found for",
    "livewire-component": "No Livewire component was found for",
    "blade-component": "No Blade component was found for",
};

const QUOTES = ['"', "'"];

const START_OF_A_TAG = "<";

const END_OF_A_NAME_IN_A_TAG = /^(?:[\s/>]|$)/;

const SIGN_THAT_MORE_IS_JOINED = /^\s*\./;

const CALLS_OF_NAMES_THAT_ARE_NOT_JUDGED = String.raw`@includeIf|View::exists|Livewire::[a-z]+`;

const CALL_OF_A_NAME_THAT_IS_NOT_JUDGED = new RegExp(
    String.raw`(?:${CALLS_OF_NAMES_THAT_ARE_NOT_JUDGED})\(\s*${finder.NAME_OF_THE_ARGUMENT}["']$`,
);

function findNamesWithoutAFile(projectFolder, filePath, lines) {
    if (checkIfFileGetsNoWarnings(projectFolder, filePath)) {
        return [];
    }

    const project = finder.readProject(projectFolder);
    const namesWithoutAFile = [];

    for (let lineNumber = 0; lineNumber < lines.length; lineNumber++) {
        const lineText = lines[lineNumber];
        const lineTextBefore = lines[lineNumber - 1] ?? "";
        const foundNames = finder.findNamesOn(lineText, lineTextBefore);

        for (const foundName of foundNames) {
            if (!checkIfNameCanBeJudged(project, foundName, lineText, lineTextBefore)) {
                continue;
            }

            const targets = finder.findTargetsIn(project, foundName);
            const hasAFile = targets.length > 0;

            if (hasAFile) {
                continue;
            }

            namesWithoutAFile.push({
                line: lineNumber,
                start: foundName.start,
                end: foundName.end,
                message: `${MESSAGES_BY_KIND[foundName.kind]} "${foundName.name}".`,
            });
        }
    }

    return namesWithoutAFile;
}

function checkIfFileGetsNoWarnings(projectFolder, filePath) {
    const relativePath = path.relative(projectFolder, filePath);
    const pathInSmallLetters = relativePath.toLowerCase();
    const partsOfThePath = pathInSmallLetters.split(path.sep);

    return partsOfThePath.some((part) => FOLDERS_WITHOUT_WARNINGS.includes(part));
}

function checkIfNameCanBeJudged(project, foundName, lineText, lineTextBefore) {
    const kindIsJudged = foundName.kind in MESSAGES_BY_KIND;

    if (!kindIsJudged) {
        return false;
    }

    if (!checkIfNamespaceIsKnown(project, foundName.name)) {
        return false;
    }

    if (!checkIfNameIsWhole(foundName, lineText)) {
        return false;
    }

    const textBeforeTheName = lineTextBefore + lineText.slice(0, foundName.start);
    const callIsNotJudged = CALL_OF_A_NAME_THAT_IS_NOT_JUDGED.test(textBeforeTheName);

    return !callIsNotJudged;
}

function checkIfNamespaceIsKnown(project, name) {
    const partsOfTheName = name.split("::");
    const hasNoNamespace = partsOfTheName.length === 1;
    const namespace = partsOfTheName[0];
    const isASubModule = project.subModuleFolders.has(namespace);
    const isAComponentNamespace = project.componentNamespaceFolders.has(namespace);

    return hasNoNamespace || isASubModule || isAComponentNamespace;
}

function checkIfNameIsWhole(foundName, lineText) {
    const characterBefore = lineText.charAt(foundName.start - 1);
    const textAfter = lineText.slice(foundName.end);
    const isInQuotes = QUOTES.includes(characterBefore);

    if (!isInQuotes) {
        const startsATag = characterBefore === START_OF_A_TAG;

        return startsATag && END_OF_A_NAME_IN_A_TAG.test(textAfter);
    }

    const closesWithItsQuote = textAfter.startsWith(characterBefore);
    const textAfterTheQuote = textAfter.slice(1);
    const moreIsJoined = SIGN_THAT_MORE_IS_JOINED.test(textAfterTheQuote);

    return closesWithItsQuote && !moreIsJoined;
}

module.exports = { findNamesWithoutAFile };
