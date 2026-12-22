"use strict";

const KEY_OF_AN_ENV_LINE =
    /^\s*(?<commentSign>#\s*)?(?:export\s+)?(?<key>[A-Za-z_][A-Za-z0-9_]*)=(?<quoteThatOpensTheValue>")?/;

const ESCAPED_BACKSLASH = "\\\\";

const QUOTE_THAT_IS_NOT_ESCAPED = /(?<!\\)"/g;

function findKeysIn(text) {
    const lines = text.split("\n");
    const keys = [];
    let isInsideAValue = false;

    for (let lineNumber = 0; lineNumber < lines.length; lineNumber++) {
        const line = lines[lineNumber];
        const numberOfQuotes = countQuotesOn(line);

        if (isInsideAValue) {
            isInsideAValue = numberOfQuotes === 0;

            continue;
        }

        const match = line.match(KEY_OF_AN_ENV_LINE);

        if (match === null) {
            continue;
        }

        const isSet = match.groups.commentSign === undefined;
        const valueOpensWithAQuote = match.groups.quoteThatOpensTheValue !== undefined;

        isInsideAValue = isSet && valueOpensWithAQuote && numberOfQuotes === 1;

        keys.push({ key: match.groups.key, line: lineNumber, isSet });
    }

    return keys;
}

function countQuotesOn(line) {
    const lineWithoutEscapedBackslashes = line.replaceAll(ESCAPED_BACKSLASH, "");
    const quotes = lineWithoutEscapedBackslashes.match(QUOTE_THAT_IS_NOT_ESCAPED) ?? [];

    return quotes.length;
}

module.exports = { findKeysIn };
