"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function makeProject(namePrefix, files) {
    const temporaryFolder = path.join(os.tmpdir(), namePrefix);
    const folderOfTheProject = fs.mkdtempSync(temporaryFolder);

    for (const [relativePath, text] of Object.entries(files)) {
        const filePath = path.join(folderOfTheProject, relativePath);
        const folder = path.dirname(filePath);

        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(filePath, text);
    }

    return folderOfTheProject;
}

module.exports = { makeProject };
