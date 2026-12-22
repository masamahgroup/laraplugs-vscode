"use strict";

const vscode = require("vscode");
const finder = require("./finder");
const hover = require("./hover");
const livewire = require("./livewire");
const suggester = require("./suggester");
const useCase = require("./use-case");
const views = require("./views");
const warnings = require("./warnings");

const DOCUMENTS = [
    { scheme: "file", language: "php" },
    { scheme: "file", language: "blade" },
    { scheme: "file", pattern: "**/*.blade.php" },
];

const CHARACTERS_THAT_ASK_FOR_SUGGESTIONS = ['"', "'", ":", "-", "."];

const COMMAND_THAT_GOES_TO_CLASS_OR_VIEW = "laraplugs.goToClassOrViewOfLivewireComponent";

const COMMAND_THAT_GOES_TO_ANOTHER_FILE_OF_THE_USE_CASE = "laraplugs.goToAnotherFileOfTheUseCase";

const COMMAND_THAT_GOES_TO_LOCATIONS = "editor.action.goToLocations";

const COMMAND_THAT_OPENS_A_FILE = "vscode.open";

const MESSAGE_WHEN_THERE_IS_NO_CLASS_OR_VIEW = "This file has no Livewire class or view to go to.";

const MESSAGE_WHEN_THERE_IS_NO_OTHER_FILE_OF_THE_USE_CASE = "This file has no other file of a use case to go to.";

const QUESTION_OF_THE_USE_CASE = "Go to which file of the use case?";

const NAME_OF_THE_WARNINGS = "laraplugs";

const SOURCE_OF_A_WARNING = "LaraPlugs";

const FILES_THAT_CHANGE_THE_WARNINGS = "**/*.php";

const MILLISECONDS_TO_WAIT_BEFORE_CHECKING = 400;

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

function findNameAtPosition(document, position) {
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

    return { projectFolder, foundName, rangeOfName };
}

function provideDefinition(document, position) {
    const nameAtPosition = findNameAtPosition(document, position);

    if (nameAtPosition === null) {
        return null;
    }

    const { projectFolder, foundName, rangeOfName } = nameAtPosition;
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

function provideHover(document, position) {
    const nameAtPosition = findNameAtPosition(document, position);

    if (nameAtPosition === null) {
        return null;
    }

    const { projectFolder, foundName, rangeOfName } = nameAtPosition;
    const places = hover.findPlacesOf(projectFolder, foundName);

    if (places.length === 0) {
        return null;
    }

    const text = new vscode.MarkdownString();

    for (const place of places) {
        text.appendMarkdown(`\`${place.place}\`\n\n`);

        if (place.source !== null) {
            text.appendCodeblock(place.source, "php");
        }
    }

    return new vscode.Hover(text, rangeOfName);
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

function findEditorOfAFile() {
    const editor = vscode.window.activeTextEditor;
    const hasAFile = editor?.document.uri.scheme === "file";

    return hasAFile ? editor : null;
}

function goToLocations(editor, locations, messageWhenThereAreNone) {
    return vscode.commands.executeCommand(
        COMMAND_THAT_GOES_TO_LOCATIONS,
        editor.document.uri,
        editor.selection.active,
        locations,
        "peek",
        messageWhenThereAreNone,
    );
}

async function goToClassOrViewOfLivewireComponent() {
    const editor = findEditorOfAFile();

    if (editor === null) {
        return;
    }

    const filePath = editor.document.uri.fsPath;
    const projectFolder = finder.findProjectFolder(filePath);
    const otherFiles = projectFolder === null ? [] : livewire.findOtherFilesOf(projectFolder, filePath);
    const startOfTheFile = new vscode.Position(0, 0);

    const locations = otherFiles.map((otherFile) => {
        const uri = vscode.Uri.file(otherFile);

        return new vscode.Location(uri, startOfTheFile);
    });

    await goToLocations(editor, locations, MESSAGE_WHEN_THERE_IS_NO_CLASS_OR_VIEW);
}

async function goToAnotherFileOfTheUseCase() {
    const editor = findEditorOfAFile();

    if (editor === null) {
        return;
    }

    const filePath = editor.document.uri.fsPath;
    const projectFolder = finder.findProjectFolder(filePath);
    const otherFiles = projectFolder === null ? [] : useCase.findOtherFilesOf(projectFolder, filePath);

    if (otherFiles.length === 0) {
        await goToLocations(editor, [], MESSAGE_WHEN_THERE_IS_NO_OTHER_FILE_OF_THE_USE_CASE);

        return;
    }

    const choices = otherFiles.map((otherFile) => ({
        label: otherFile.name,
        description: otherFile.detail,
        filePath: otherFile.filePath,
    }));

    const isTheOnlyChoice = choices.length === 1;
    const question = { placeHolder: QUESTION_OF_THE_USE_CASE, matchOnDescription: true };
    const chosen = isTheOnlyChoice ? choices[0] : await vscode.window.showQuickPick(choices, question);

    if (chosen === undefined) {
        return;
    }

    const uri = vscode.Uri.file(chosen.filePath);

    await vscode.window.showTextDocument(uri);
}

function checkIfDocumentIsOurs(document) {
    const matchOfTheDocument = vscode.languages.match(DOCUMENTS, document);

    return matchOfTheDocument > 0;
}

function makeWarningsOf(document) {
    const filePath = document.uri.fsPath;
    const projectFolder = finder.findProjectFolder(filePath);

    if (projectFolder === null) {
        return [];
    }

    const text = document.getText();
    const lines = text.split(/\r?\n/);
    const namesWithoutAFile = warnings.findNamesWithoutAFile(projectFolder, filePath, lines);

    return namesWithoutAFile.map((found) => {
        const rangeOfName = makeRangeOnLine(found.line, found.start, found.end);
        const warning = new vscode.Diagnostic(rangeOfName, found.message, vscode.DiagnosticSeverity.Warning);

        warning.source = SOURCE_OF_A_WARNING;

        return warning;
    });
}

function makeFixThatCreatesAView(viewFile, warning) {
    const title = `Create ${viewFile.place}`;
    const uri = vscode.Uri.file(viewFile.filePath);
    const fix = new vscode.CodeAction(title, vscode.CodeActionKind.QuickFix);

    fix.diagnostics = [warning];
    fix.edit = new vscode.WorkspaceEdit();
    fix.edit.createFile(uri, { ignoreIfExists: true });
    fix.command = { command: COMMAND_THAT_OPENS_A_FILE, title, arguments: [uri] };

    return fix;
}

function provideCodeActions(document, range, context) {
    const ourWarnings = context.diagnostics.filter((warning) => warning.source === SOURCE_OF_A_WARNING);
    const fixes = [];

    for (const warning of ourWarnings) {
        const nameAtPosition = findNameAtPosition(document, warning.range.start);

        if (nameAtPosition === null) {
            continue;
        }

        const { projectFolder, foundName } = nameAtPosition;
        const viewFiles = views.findViewFilesToMake(projectFolder, foundName);

        for (const viewFile of viewFiles) {
            const fix = makeFixThatCreatesAView(viewFile, warning);

            fixes.push(fix);
        }
    }

    return fixes;
}

function makeCheckThatWaits(checkDocument) {
    const documentsThatWait = new Set();
    let wait = null;

    const checkDocumentsThatWait = () => {
        for (const document of documentsThatWait) {
            checkDocument(document);
        }

        documentsThatWait.clear();
    };

    return (documents) => {
        const ourDocuments = documents.filter(checkIfDocumentIsOurs);

        if (ourDocuments.length === 0) {
            return;
        }

        for (const document of ourDocuments) {
            documentsThatWait.add(document);
        }

        clearTimeout(wait);

        wait = setTimeout(checkDocumentsThatWait, MILLISECONDS_TO_WAIT_BEFORE_CHECKING);
    };
}

function keepWarningsUpToDate() {
    const warningsOfDocuments = vscode.languages.createDiagnosticCollection(NAME_OF_THE_WARNINGS);
    const filesThatChangeTheWarnings = vscode.workspace.createFileSystemWatcher(FILES_THAT_CHANGE_THE_WARNINGS);

    const checkDocument = (document) => {
        if (document.isClosed) {
            return;
        }

        const warningsOfTheDocument = makeWarningsOf(document);

        warningsOfDocuments.set(document.uri, warningsOfTheDocument);
    };

    const checkSoon = makeCheckThatWaits(checkDocument);
    const checkOpenDocumentsSoon = () => checkSoon(vscode.workspace.textDocuments);
    const checkOpenedDocumentSoon = (document) => checkSoon([document]);
    const checkChangedDocumentSoon = (change) => checkSoon([change.document]);
    const forgetWarningsOf = (document) => warningsOfDocuments.delete(document.uri);

    checkOpenDocumentsSoon();

    return [
        warningsOfDocuments,
        filesThatChangeTheWarnings,
        vscode.workspace.onDidOpenTextDocument(checkOpenedDocumentSoon),
        vscode.workspace.onDidChangeTextDocument(checkChangedDocumentSoon),
        vscode.workspace.onDidCloseTextDocument(forgetWarningsOf),
        filesThatChangeTheWarnings.onDidCreate(checkOpenDocumentsSoon),
        filesThatChangeTheWarnings.onDidDelete(checkOpenDocumentsSoon),
    ];
}

function activate(context) {
    const definitionProvider = { provideDefinition };
    const hoverProvider = { provideHover };
    const completionProvider = { provideCompletionItems };
    const definitions = vscode.languages.registerDefinitionProvider(DOCUMENTS, definitionProvider);
    const hovers = vscode.languages.registerHoverProvider(DOCUMENTS, hoverProvider);

    const fixProvider = { provideCodeActions };
    const kindsOfFixes = { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] };
    const fixes = vscode.languages.registerCodeActionsProvider(DOCUMENTS, fixProvider, kindsOfFixes);

    const completions = vscode.languages.registerCompletionItemProvider(
        DOCUMENTS,
        completionProvider,
        ...CHARACTERS_THAT_ASK_FOR_SUGGESTIONS,
    );

    const commandThatGoesToClassOrView = vscode.commands.registerCommand(
        COMMAND_THAT_GOES_TO_CLASS_OR_VIEW,
        goToClassOrViewOfLivewireComponent,
    );

    const commandThatGoesToAnotherFileOfTheUseCase = vscode.commands.registerCommand(
        COMMAND_THAT_GOES_TO_ANOTHER_FILE_OF_THE_USE_CASE,
        goToAnotherFileOfTheUseCase,
    );

    const partsThatKeepWarningsUpToDate = keepWarningsUpToDate();

    context.subscriptions.push(
        definitions,
        hovers,
        fixes,
        completions,
        commandThatGoesToClassOrView,
        commandThatGoesToAnotherFileOfTheUseCase,
        ...partsThatKeepWarningsUpToDate,
    );
}

function deactivate() {}

module.exports = { activate, deactivate };
