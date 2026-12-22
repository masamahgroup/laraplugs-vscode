"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");

const useCase = require("../use-case");
const { makeProject } = require("../test-support/make-project");

const USERS = "app-modules/UsersModule";

const COUNTRIES = "app-modules/CountriesModule";

const SERVICE = `${USERS}/Services/Auth/LoginAttemptService.php`;

const INTERFACE = `${USERS}/Contracts/ServiceInterfaces/Auth/LoginAttemptServiceInterface.php`;

const FACADE = `${USERS}/Facades/ServiceFacades/Auth/LoginAttemptServiceFacade.php`;

const DTO = `${USERS}/DataTransferObjects/Auth/LoginAttemptDto.php`;

const ACTION = `${USERS}/Actions/LoginAttemptServiceAction.php`;

const TEST = `${USERS}/Sources/Auth/Tests/LoginAttemptServiceTest.php`;

const TEST_OF_THE_ACTION = `${USERS}/Sources/Users/Tests/LoginAttemptServiceActionTest.php`;

const PARTS_OF_THE_USE_CASE = [
    `Service: ${SERVICE}`,
    `Interface: ${INTERFACE}`,
    `Facade: ${FACADE}`,
    `DTO: ${DTO}`,
    `Action: ${ACTION}`,
    `Test: ${TEST}`,
    `Test of the action: ${TEST_OF_THE_ACTION}`,
];

const FILES_OF_THE_PROJECT = {
    "artisan": "",
    "app/DataTransferObjects/RateLimiterResultDto.php": "",
    [SERVICE]: "",
    [INTERFACE]: "",
    [FACADE]: "",
    [DTO]: "",
    [ACTION]: "",
    [TEST]: "",
    [TEST_OF_THE_ACTION]: "",
    "app-modules/README.md": "",
    [`${USERS}/Services/Auth/OtherLoginAttemptService.php`]: "",
    [`${USERS}/Contracts/RepositoryInterfaces/LoginAttemptServiceInterface.php`]: "",
    [`${USERS}/Sources/Auth/Stubs/LoginAttemptServiceTest.php`]: "",
    [`${USERS}/Services/Auth/LoginAttemptService.md`]: "",
    [`${USERS}/Services/SmsPortalService.php`]: "",
    [`${USERS}/Services/UpdateUserService.php`]: "",
    [`${USERS}/DataTransferObjects/UpdateUserDto.php`]: "",
    [`${USERS}/Models/User.php`]: "",
    [`${USERS}/Sources/Auth/Http/LoginAttemptDto.php`]: "",
    [`${USERS}/Sources/Auth/Livewire/Components/LoginAttemptComponent.php`]: "",
    [`${USERS}/Sources/Auth/Tests/LoginAttemptComponentTest.php`]: "",
    [`${COUNTRIES}/Services/LoginAttemptService.php`]: "",
    [`${COUNTRIES}/DataTransferObjects/LoginAttemptDto.php`]: "",
};

let projectFolder = "";

function otherFilesOf(relativePath) {
    const filePath = path.join(projectFolder, relativePath);
    const otherFiles = useCase.findOtherFilesOf(projectFolder, filePath);

    return otherFiles.map((otherFile) => `${otherFile.name}: ${otherFile.detail}`);
}

before(() => {
    projectFolder = makeProject("laraplugs-vscode-use-case-", FILES_OF_THE_PROJECT);
});

after(() => {
    fs.rmSync(projectFolder, { recursive: true, force: true });
});

test("offers, from a service, the other parts of the same name: each from its own folder, in a set order", () => {
    assert.deepEqual(otherFilesOf(SERVICE), [
        `Interface: ${INTERFACE}`,
        `Facade: ${FACADE}`,
        `DTO: ${DTO}`,
        `Action: ${ACTION}`,
        `Test: ${TEST}`,
        `Test of the action: ${TEST_OF_THE_ACTION}`,
    ]);
});

test("offers the rest of the use case from every one of its parts", () => {
    const files = [INTERFACE, FACADE, DTO, ACTION, TEST, TEST_OF_THE_ACTION];

    for (const file of files) {
        const partsWithoutTheFile = PARTS_OF_THE_USE_CASE.filter((part) => !part.endsWith(`: ${file}`));

        assert.deepEqual(otherFilesOf(file), partsWithoutTheFile, file);
    }
});

test("stays inside the module of the file", () => {
    const serviceOfTheOtherModule = `${COUNTRIES}/Services/LoginAttemptService.php`;
    const dtoOfTheOtherModule = `${COUNTRIES}/DataTransferObjects/LoginAttemptDto.php`;

    assert.deepEqual(otherFilesOf(serviceOfTheOtherModule), [`DTO: ${dtoOfTheOtherModule}`]);
});

test("tells where each offered file is", () => {
    const filePath = path.join(projectFolder, `${USERS}/Services/UpdateUserService.php`);
    const otherFiles = useCase.findOtherFilesOf(projectFolder, filePath);
    const fileOfTheDto = path.join(projectFolder, `${USERS}/DataTransferObjects/UpdateUserDto.php`);

    assert.deepEqual(otherFiles, [
        { name: "DTO", filePath: fileOfTheDto, detail: `${USERS}/DataTransferObjects/UpdateUserDto.php` },
    ]);
});

test("goes nowhere from a file that is no part of a use case, or the only part of one", () => {
    const cases = [
        `${USERS}/Models/User.php`,
        `${USERS}/Services/SmsPortalService.php`,
        `${USERS}/Sources/Auth/Livewire/Components/LoginAttemptComponent.php`,
        `${USERS}/Sources/Auth/Tests/LoginAttemptComponentTest.php`,
        `${USERS}/Services/Auth/LoginAttemptService.md`,
        "app/DataTransferObjects/RateLimiterResultDto.php",
        "app-modules/README.md",
        "artisan",
    ];

    for (const relativePath of cases) {
        assert.deepEqual(otherFilesOf(relativePath), [], relativePath);
    }
});
