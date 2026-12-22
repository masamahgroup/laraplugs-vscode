"use strict";

const fs = require("node:fs");
const path = require("node:path");

const finder = require("./finder");
const useCase = require("./use-case");

const ENDING_OF_A_FILE_WITH_PHP = /(?:\.blade)?\.php$/;

const ENDING_OF_A_BLADE_FILE = ".blade.php";

const ENDING_OF_A_PHP_FILE = ".php";

const ENDING_OF_A_TEST_FILE = "Test.php";

const ENDINGS_OF_THE_TEST_OF_A_FILE = [ENDING_OF_A_TEST_FILE, `BladeComponent${ENDING_OF_A_TEST_FILE}`];

const FOLDER_OF_THE_TESTS_OF_THE_PROJECT = "tests";

const SETTINGS_FILE_OF_MAGO = "mago.toml";

const TOOLS_OF_MAGO = ["fmt", "lint", "analyze"];

function findArtisanCommandsIn(output) {
    const list = readJson(output);
    const commands = list?.commands;

    if (!Array.isArray(commands)) {
        return null;
    }

    const commandsToShow = commands.filter((command) => !command.hidden);

    return commandsToShow.map((command) => ({
        name: command.name,
        description: command.description,
        usage: command.usage[0],
    }));
}

function readJson(text) {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function makeRunOfArtisan(nameOfTheCommand, restOfTheLine) {
    const commandLine = `php artisan ${nameOfTheCommand} ${restOfTheLine.trim()}`;

    return { name: `artisan ${nameOfTheCommand}`, commandLine: commandLine.trim() };
}

function findTestFilesOf(projectFolder, filePath) {
    const fileName = path.basename(filePath);
    const isATest = fileName.endsWith(ENDING_OF_A_TEST_FILE);

    if (isATest) {
        return [filePath];
    }

    const testFilesWithTheName = findTestFilesNamedAfter(projectFolder, filePath);
    const hasATestWithItsName = testFilesWithTheName.length > 0;

    if (hasATestWithItsName) {
        return testFilesWithTheName;
    }

    const otherFilesOfTheUseCase = useCase.findOtherFilesOf(projectFolder, filePath);
    const filePathsOfTheUseCase = otherFilesOfTheUseCase.map((otherFile) => otherFile.filePath);

    return filePathsOfTheUseCase.filter((otherFile) => otherFile.endsWith(ENDING_OF_A_TEST_FILE));
}

function findTestFilesNamedAfter(projectFolder, filePath) {
    const fileName = path.basename(filePath);
    const nameWithoutEnding = fileName.replace(ENDING_OF_A_FILE_WITH_PHP, "");
    const nameOfTheClass = finder.studlyCase(nameWithoutEnding);
    const namesOfTheTest = ENDINGS_OF_THE_TEST_OF_A_FILE.map((ending) => `${nameOfTheClass}${ending}`);
    const testFolders = findTestFoldersFor(projectFolder, filePath);
    const testFiles = [];

    for (const testFolder of testFolders) {
        const files = finder.findFilesIn(testFolder);
        const filesWithTheName = files.filter((file) => checkIfFileHasOneOfTheNames(file, namesOfTheTest));

        for (const fileWithTheName of filesWithTheName) {
            testFiles.push(path.join(testFolder, fileWithTheName));
        }
    }

    return testFiles;
}

function checkIfFileHasOneOfTheNames(file, names) {
    const fileName = path.posix.basename(file);

    return names.includes(fileName);
}

function findTestFoldersFor(projectFolder, filePath) {
    const moduleFolder = useCase.findModuleFolderOf(projectFolder, filePath);
    const testFoldersOfTheModule = useCase.findTestFoldersOfAModule(moduleFolder);
    const testFolderOfTheProject = path.join(projectFolder, FOLDER_OF_THE_TESTS_OF_THE_PROJECT);

    return [...testFoldersOfTheModule, testFolderOfTheProject];
}

function makeRunOfTests(projectFolder, testFiles) {
    const places = testFiles.map((testFile) => makePathWithSlashes(projectFolder, testFile));

    return { name: "Tests", command: "php", values: ["artisan", "test", "--compact", ...places] };
}

function makeRunsOfMago(projectFolder, filePath) {
    const isABladeFile = filePath.endsWith(ENDING_OF_A_BLADE_FILE);
    const isAPhpFile = filePath.endsWith(ENDING_OF_A_PHP_FILE) && !isABladeFile;
    const settingsFile = path.join(projectFolder, SETTINGS_FILE_OF_MAGO);
    const projectUsesMago = fs.existsSync(settingsFile);

    if (!isAPhpFile || !projectUsesMago) {
        return [];
    }

    const place = makePathWithSlashes(projectFolder, filePath);

    return TOOLS_OF_MAGO.map((tool) => ({ name: `Mago ${tool}`, command: "mago", values: [tool, place] }));
}

function makePathWithSlashes(fromFolder, filePath) {
    const relativePath = path.relative(fromFolder, filePath);

    return relativePath.split(path.sep).join("/");
}

module.exports = { findArtisanCommandsIn, findTestFilesOf, makeRunOfArtisan, makeRunOfTests, makeRunsOfMago };
