"use strict";

const path = require("node:path");

const finder = require("./finder");

const PHP_ENDING = ".php";

const FOLDER_OF_THE_MODULES = "app-modules";

const FOLDER_OF_THE_SUB_MODULES = "Sources";

const FOLDER_OF_THE_TESTS = "Tests";

const PARTS_OF_A_USE_CASE = [
    { name: "Service", folder: "Services", ending: "Service" },
    { name: "Interface", folder: "Contracts/ServiceInterfaces", ending: "ServiceInterface" },
    { name: "Facade", folder: "Facades/ServiceFacades", ending: "ServiceFacade" },
    { name: "DTO", folder: "DataTransferObjects", ending: "Dto" },
    { name: "Action", folder: "Actions", ending: "ServiceAction" },
    { name: "Test", folder: null, ending: "ServiceTest" },
    { name: "Test of the action", folder: null, ending: "ServiceActionTest" },
];

function findOtherFilesOf(projectFolder, filePath) {
    const useCase = findUseCaseOf(projectFolder, filePath);

    if (useCase === null) {
        return [];
    }

    const otherFiles = [];

    for (const part of PARTS_OF_A_USE_CASE) {
        const filesOfThePart = findFilesOfAPart(useCase, part);
        const otherFilesOfThePart = filesOfThePart.filter((fileOfThePart) => fileOfThePart !== filePath);

        for (const otherFile of otherFilesOfThePart) {
            const detail = makePathWithSlashes(projectFolder, otherFile);

            otherFiles.push({ name: part.name, filePath: otherFile, detail });
        }
    }

    return otherFiles;
}

function findUseCaseOf(projectFolder, filePath) {
    const fileName = path.basename(filePath);
    const part = PARTS_OF_A_USE_CASE.find((possiblePart) => fileName.endsWith(`${possiblePart.ending}${PHP_ENDING}`));

    if (part === undefined) {
        return null;
    }

    const endingOfTheFile = `${part.ending}${PHP_ENDING}`;
    const name = fileName.slice(0, -endingOfTheFile.length);
    const moduleFolder = findModuleFolderOf(projectFolder, filePath);

    return { name, moduleFolder };
}

function findModuleFolderOf(projectFolder, filePath) {
    const modulesFolder = path.join(projectFolder, FOLDER_OF_THE_MODULES);
    const pathInTheModules = makePathWithSlashes(modulesFolder, filePath);
    const [moduleName] = pathInTheModules.split("/");

    return path.join(modulesFolder, moduleName);
}

function findFilesOfAPart(useCase, part) {
    const fileName = `${useCase.name}${part.ending}${PHP_ENDING}`;
    const folders = findFoldersOfAPart(useCase.moduleFolder, part);
    const filesOfThePart = [];

    for (const folder of folders) {
        const files = finder.findFilesIn(folder);
        const filesWithTheName = files.filter((file) => path.posix.basename(file) === fileName);

        for (const fileWithTheName of filesWithTheName) {
            filesOfThePart.push(path.join(folder, fileWithTheName));
        }
    }

    return filesOfThePart;
}

function findFoldersOfAPart(moduleFolder, part) {
    if (part.folder !== null) {
        return [path.join(moduleFolder, part.folder)];
    }

    return findTestFoldersOfAModule(moduleFolder);
}

function findTestFoldersOfAModule(moduleFolder) {
    const folderOfTheSubModules = path.join(moduleFolder, FOLDER_OF_THE_SUB_MODULES);
    const namesOfTheSubModules = finder.findNamesOfFoldersIn(folderOfTheSubModules);

    return namesOfTheSubModules.map((nameOfTheSubModule) =>
        path.join(folderOfTheSubModules, nameOfTheSubModule, FOLDER_OF_THE_TESTS),
    );
}

function makePathWithSlashes(fromFolder, filePath) {
    const relativePath = path.relative(fromFolder, filePath);

    return relativePath.split(path.sep).join("/");
}

module.exports = { findModuleFolderOf, findOtherFilesOf, findTestFoldersOfAModule };
