"use strict";

const fs = require("node:fs");
const path = require("node:path");

const finder = require("./finder");

const BLADE_ENDING = ".blade.php";

const PHP_ENDING = ".php";

const CLASS_FOLDER_OF_A_SUB_MODULE = "Livewire";

const START_OF_A_METHOD = /\bfunction\s+(?=\w+\s*\()/;

const START_OF_RENDER = /^render\s*\(/;

const VIEW_THAT_IS_RENDERED = new RegExp(
    String.raw`\bview\(\s*${finder.NAME_OF_THE_ARGUMENT}["'](?<name>[^"']+)["']`,
    "g",
);

function findOtherFilesOf(projectFolder, filePath) {
    if (!fs.existsSync(filePath)) {
        return [];
    }

    const isAView = filePath.endsWith(BLADE_ENDING);
    const fileBesideIt = findFileBeside(filePath, isAView);

    if (fs.existsSync(fileBesideIt)) {
        return [fileBesideIt];
    }

    const project = finder.readProject(projectFolder);

    return isAView ? findClassFilesOfAView(project, filePath) : findViewFilesOfAClass(project, filePath);
}

function findFileBeside(filePath, isAView) {
    if (isAView) {
        return `${filePath.slice(0, -BLADE_ENDING.length)}${PHP_ENDING}`;
    }

    return `${filePath.slice(0, -PHP_ENDING.length)}${BLADE_ENDING}`;
}

function findViewFilesOfAClass(project, classFile) {
    const namesOfTheViews = finder.askTheSourceOf(classFile, findNamesOfTheViewsIn);
    const viewFiles = [];

    for (const nameOfTheView of namesOfTheViews) {
        const possibleFiles = finder.findViewFiles(project, nameOfTheView);
        const viewFile = possibleFiles.find((possibleFile) => fs.existsSync(possibleFile));
        const isNewToTheList = viewFile !== undefined && !viewFiles.includes(viewFile);

        if (isNewToTheList) {
            viewFiles.push(viewFile);
        }
    }

    return viewFiles;
}

function findNamesOfTheViewsIn(source) {
    const methods = source.split(START_OF_A_METHOD);
    const render = methods.find((method) => START_OF_RENDER.test(method));

    if (render === undefined) {
        return [];
    }

    const matches = [...render.matchAll(VIEW_THAT_IS_RENDERED)];

    return matches.map((match) => match.groups.name);
}

function findClassFilesOfAView(project, viewFile) {
    const classFiles = findClassFilesOfLivewire(project);

    return classFiles.filter((classFile) => {
        const viewFilesOfTheClass = findViewFilesOfAClass(project, classFile);

        return viewFilesOfTheClass.includes(viewFile);
    });
}

function findClassFilesOfLivewire(project) {
    const classFolders = findClassFoldersOfLivewire(project);
    const classFiles = [];

    for (const classFolder of classFolders) {
        const files = finder.findFilesIn(classFolder);
        const phpFiles = files.filter((file) => file.endsWith(PHP_ENDING));

        for (const phpFile of phpFiles) {
            classFiles.push(path.join(classFolder, phpFile));
        }
    }

    return classFiles;
}

function findClassFoldersOfLivewire(project) {
    const classFoldersOfTheProject = finder.findClassFoldersOfLivewire(project, null);
    const subModuleFolders = [...project.subModuleFolders.values()];

    const classFoldersOfTheSubModules = subModuleFolders.map((subModuleFolder) =>
        path.join(subModuleFolder, CLASS_FOLDER_OF_A_SUB_MODULE),
    );

    return [...classFoldersOfTheProject, ...classFoldersOfTheSubModules];
}

module.exports = { findOtherFilesOf };
