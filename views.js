"use strict";

const path = require("node:path");

const finder = require("./finder");

const KIND_OF_A_VIEW = "view";

function findViewFilesToMake(projectFolder, foundName) {
    const isAView = foundName.kind === KIND_OF_A_VIEW;

    if (!isAView) {
        return [];
    }

    const project = finder.readProject(projectFolder);
    const viewFiles = finder.findViewFiles(project, foundName.name);

    return viewFiles.map((filePath) => {
        const relativePath = path.relative(projectFolder, filePath);
        const place = relativePath.split(path.sep).join("/");

        return { filePath, place };
    });
}

module.exports = { findViewFilesToMake };
