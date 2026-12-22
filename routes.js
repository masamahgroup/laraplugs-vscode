"use strict";

const ACTIONS_BY_KIND_OF_RESOURCE = {
    resource: ["index", "create", "store", "show", "edit", "update", "destroy"],
    apiResource: ["index", "store", "show", "update", "destroy"],
};

const PARTS_OF_A_ROUTE_FILE = new RegExp(
    [
        String.raw`(?<comment>//[^\n]*|#(?!\[)[^\n]*|/\*[\s\S]*?\*/)`,
        String.raw`(?:->|::)(?:name|as)\(\s*["'](?<name>[^"']*)["']\s*,?\s*\)`,
        String.raw`["']as["']\s*=>\s*["'](?<nameOfAGroup>[^"']*)["']`,
        String.raw`::(?<kindOfResource>resource|apiResource)\(\s*["'](?<resource>[^"']+)["']`,
        String.raw`(?<group>(?:->|::)group\()`,
        String.raw`(?<text>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')`,
        String.raw`(?<startOfABlock>\{)`,
        String.raw`(?<endOfABlock>\})`,
        String.raw`(?<endOfAStatement>;)`,
    ].join("|"),
    "g",
);

const LIST_OF_ACTIONS = /->(?<kind>only|except)\((?<actions>[^)]*)\)/;

const NAMES_OF_ITS_OWN = /->names?\(/;

const TEXT_IN_QUOTES = /["'](?<text>[^"']*)["']/g;

function findRouteNamesIn(text) {
    const firstBlock = makeBlock("");
    const openBlocks = [firstBlock];
    const routeNames = [];
    const matches = text.matchAll(PARTS_OF_A_ROUTE_FILE);

    for (const match of matches) {
        const parts = match.groups;
        const block = openBlocks.at(-1);
        const nameOfTheStatement = parts.name ?? parts.nameOfAGroup;

        if (nameOfTheStatement !== undefined) {
            block.names.push(nameOfTheStatement);
        }

        if (parts.resource !== undefined) {
            block.resource = { kind: parts.kindOfResource, name: parts.resource, start: match.index };
        }

        if (parts.group !== undefined) {
            block.isAGroup = true;
        }

        if (parts.startOfABlock !== undefined) {
            const prefixInside = block.prefix + block.names.join("");
            const blockInside = makeBlock(prefixInside);

            openBlocks.push(blockInside);
        }

        if (parts.endOfABlock !== undefined && openBlocks.length > 1) {
            openBlocks.pop();
        }

        if (parts.endOfAStatement !== undefined) {
            const namesOfTheStatement = findNamesOfTheStatement(block, text, match.index);

            routeNames.push(...namesOfTheStatement);
            startANewStatement(block);
        }
    }

    return routeNames;
}

function makeBlock(prefix) {
    return { prefix, names: [], isAGroup: false, resource: null };
}

function startANewStatement(block) {
    block.names = [];
    block.isAGroup = false;
    block.resource = null;
}

function findNamesOfTheStatement(block, text, endOfTheStatement) {
    if (block.isAGroup) {
        return [];
    }

    if (block.resource !== null) {
        const textOfTheResource = text.slice(block.resource.start, endOfTheStatement);

        return findNamesOfAResource(block, textOfTheResource);
    }

    if (block.names.length === 0) {
        return [];
    }

    return [block.prefix + block.names.join("")];
}

function findNamesOfAResource(block, textOfTheResource) {
    const hasNamesOfItsOwn = NAMES_OF_ITS_OWN.test(textOfTheResource);

    if (hasNamesOfItsOwn) {
        return [];
    }

    const actions = ACTIONS_BY_KIND_OF_RESOURCE[block.resource.kind];
    const listOfActions = textOfTheResource.match(LIST_OF_ACTIONS);
    const keptActions = keepActions(actions, listOfActions);
    const partsOfTheName = block.resource.name.split("/");
    const lastPartOfTheName = partsOfTheName.at(-1);

    return keptActions.map((action) => `${block.prefix}${lastPartOfTheName}.${action}`);
}

function keepActions(actions, listOfActions) {
    if (listOfActions === null) {
        return actions;
    }

    const matches = [...listOfActions.groups.actions.matchAll(TEXT_IN_QUOTES)];
    const listedActions = matches.map((match) => match.groups.text);
    const listNamesTheKeptOnes = listOfActions.groups.kind === "only";

    return actions.filter((action) => listedActions.includes(action) === listNamesTheKeptOnes);
}

module.exports = { findRouteNamesIn };
