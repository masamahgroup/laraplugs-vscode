"use strict";

const vscode = require("vscode");
const finder = require("./finder");
const suggester = require("./suggester");

const DOCUMENTS = [
    { scheme: "file", language: "php" },
    { scheme: "file", language: "blade" },
    { scheme: "file", pattern: "**/*.blade.php" },
];

const CHARACTERS_THAT_ASK_FOR_SUGGESTIONS = ['"', "'", ":", "-", "."];

const ICONS_BY_KIND = {
    "view": vscode.CompletionItemKind.File,
    "livewire-component": vscode.CompletionItemKind.Class,
    "blade-component": vscode.CompletionItemKind.Class,
    "config": vscode.CompletionItemKind.Property,
    "route": vscode.CompletionItemKind.Reference,
    "env": vscode.CompletionItemKind.Constant,
};

function readLinesAt(document, position) {
    const lineText = document.lineAt(position.line).text;
    const isFirstLine = position.line === 0;
    const lineTextBefore = isFirstLine ? "" : document.lineAt(position.line - 1).text;

    return { lineText, lineTextBefore };
}

function makeRangeOnLine(line, start, end) {
    const startOfRange = new vscode.Position(line, start);
    const endOfRange = new vscode.Position(line, end);

    return new vscode.Range(startOfRange, endOfRange);
}

function provideDefinition(document, position) {
    const projectFolder = finder.findProjectFolder(document.uri.fsPath);

    if (projectFolder === null) {
        return null;
    }

    const { lineText, lineTextBefore } = readLinesAt(document, position);
    const foundName = finder.findNameAt(lineText, position.character, lineTextBefore);

    if (foundName === null) {
        return null;
    }

    const rangeOfName = makeRangeOnLine(position.line, foundName.start, foundName.end);
    const targets = finder.findTargets(projectFolder, foundName);

    return targets.map((target) => {
        const rangeOfTarget = makeRangeOnLine(target.line, 0, 0);

        return {
            originSelectionRange: rangeOfName,
            targetUri: vscode.Uri.file(target.filePath),
            targetRange: rangeOfTarget,
            targetSelectionRange: rangeOfTarget,
        };
    });
}

function provideCompletionItems(document, position) {
    const projectFolder = finder.findProjectFolder(document.uri.fsPath);

    if (projectFolder === null) {
        return null;
    }

    const { lineText, lineTextBefore } = readLinesAt(document, position);
    const place = suggester.findPlaceAt(lineText, position.character, lineTextBefore);

    if (place === null) {
        return null;
    }

    const rangeOfName = makeRangeOnLine(position.line, place.start, place.end);
    const suggestions = suggester.findSuggestions(projectFolder, place.kind);

    return suggestions.map((suggestion) => {
        const icon = ICONS_BY_KIND[suggestion.kind];
        const item = new vscode.CompletionItem(suggestion.name, icon);

        item.detail = suggestion.detail;
        item.range = rangeOfName;

        return item;
    });
}

function activate(context) {
    const definitionProvider = { provideDefinition };
    const completionProvider = { provideCompletionItems };
    const definitions = vscode.languages.registerDefinitionProvider(DOCUMENTS, definitionProvider);

    const completions = vscode.languages.registerCompletionItemProvider(
        DOCUMENTS,
        completionProvider,
        ...CHARACTERS_THAT_ASK_FOR_SUGGESTIONS,
    );

    context.subscriptions.push(definitions, completions);
}

function deactivate() {}

module.exports = { activate, deactivate };
