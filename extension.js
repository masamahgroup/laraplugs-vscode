"use strict";

const vscode = require("vscode");
const finder = require("./finder");

const DOCUMENTS = [
    { scheme: "file", language: "php" },
    { scheme: "file", language: "blade" },
    { scheme: "file", pattern: "**/*.blade.php" },
];

function provideDefinition(document, position) {
    const projectFolder = finder.findProjectFolder(document.uri.fsPath);

    if (projectFolder === null) {
        return null;
    }

    const lineText = document.lineAt(position.line).text;
    const isFirstLine = position.line === 0;
    const lineTextBefore = isFirstLine ? "" : document.lineAt(position.line - 1).text;
    const foundName = finder.findNameAt(lineText, position.character, lineTextBefore);

    if (foundName === null) {
        return null;
    }

    const startOfName = new vscode.Position(position.line, foundName.start);
    const endOfName = new vscode.Position(position.line, foundName.end);
    const rangeOfName = new vscode.Range(startOfName, endOfName);
    const targets = finder.findTargets(projectFolder, foundName);

    return targets.map((target) => {
        const startOfTarget = new vscode.Position(target.line, 0);
        const rangeOfTarget = new vscode.Range(startOfTarget, startOfTarget);

        return {
            originSelectionRange: rangeOfName,
            targetUri: vscode.Uri.file(target.filePath),
            targetRange: rangeOfTarget,
            targetSelectionRange: rangeOfTarget,
        };
    });
}

function activate(context) {
    const provider = { provideDefinition };
    const registration = vscode.languages.registerDefinitionProvider(DOCUMENTS, provider);

    context.subscriptions.push(registration);
}

function deactivate() {}

module.exports = { activate, deactivate };
