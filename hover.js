"use strict";

const path = require("node:path");

const finder = require("./finder");

const KINDS_THAT_OPEN_ON_A_LINE = ["config", "route", "env"];

const MOST_LINES_OF_A_VALUE = 12;

const SIGN_THAT_THERE_IS_MORE = "…";

const START_OF_A_CLOSING_LINE = /^\s*[\])]/;

function findPlacesOf(projectFolder, foundName) {
    const targets = finder.findTargets(projectFolder, foundName);
    const opensOnALine = KINDS_THAT_OPEN_ON_A_LINE.includes(foundName.kind);
    const isAConfig = foundName.kind === "config";

    return targets.map((target) => {
        const relativePath = path.relative(projectFolder, target.filePath);
        const pathWithSlashes = relativePath.split(path.sep).join("/");
        const place = opensOnALine ? `${pathWithSlashes}:${target.line + 1}` : pathWithSlashes;
        const isOnAKey = isAConfig && target.line > 0;
        const source = isOnAKey ? readValueOfTheKey(target) : null;

        return { place, source };
    });
}

function readValueOfTheKey(target) {
    const lines = finder.askTheSourceOf(target.filePath, splitIntoLines);
    const indentOfTheKey = finder.findIndentOf(lines[target.line]);
    const lastLine = findLastLineOfTheValue(lines, target.line);
    const linesOfTheValue = lines.slice(target.line, lastLine + 1);
    const linesWithoutTheIndent = linesOfTheValue.map((line) => line.slice(indentOfTheKey));
    const linesToShow = linesWithoutTheIndent.slice(0, MOST_LINES_OF_A_VALUE);
    const thereIsMore = linesWithoutTheIndent.length > MOST_LINES_OF_A_VALUE;

    if (thereIsMore) {
        linesToShow.push(SIGN_THAT_THERE_IS_MORE);
    }

    return linesToShow.join("\n");
}

function splitIntoLines(source) {
    return source.split(/\r?\n/);
}

function findLastLineOfTheValue(lines, lineOfTheKey) {
    const indentOfTheKey = finder.findIndentOf(lines[lineOfTheKey]);
    let lastLine = lineOfTheKey;

    for (let lineNumber = lineOfTheKey + 1; lineNumber < lines.length; lineNumber++) {
        const line = lines[lineNumber];
        const lineIsBlank = line.trim() === "";

        if (lineIsBlank) {
            continue;
        }

        const indentOfLine = finder.findIndentOf(line);
        const isInsideTheValue = indentOfLine > indentOfTheKey;
        const closesTheValue = indentOfLine === indentOfTheKey && START_OF_A_CLOSING_LINE.test(line);

        if (!isInsideTheValue && !closesTheValue) {
            break;
        }

        lastLine = lineNumber;
    }

    return lastLine;
}

module.exports = { findPlacesOf };
