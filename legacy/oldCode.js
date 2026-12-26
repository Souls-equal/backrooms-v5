// ============================================================
api.broadcastMessage("[GAME] #7 data_lobby.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 7ème
//  DATA : Modes de jeu · Prix du shop
// ============================================================

// ============================================================
//  MODES DE JEU
// ============================================================

var GAME_MODES = {
    normal: {
        stats: {
            hunger:  { max: 100, decay: 1,   damage: 5  },
            stamina: { max: 100, drain: 0.7, regen: 0.4, minSpeed: 0.3, exhaustRecovery: 15 }
        },
        item:  { medkit: { healTime: 3000, moveTolerance: 0.1 } },
        level: 1
    },
    hardcore: {
        stats: {
            hunger:  { max: 100, decay: 2.5, damage: 10 },
            stamina: { max: 100, drain: 1.5, regen: 0.2, minSpeed: 0.3, exhaustRecovery: 20 }
        },
        item:  { medkit: { healTime: 6000, moveTolerance: 0.1 } },
        level: 1
    },
    tutorial: {
        stats: {
            hunger:  { max: 100, decay: 1,   damage: 1  },
            stamina: { max: 100, drain: 0.5, regen: 0.5, minSpeed: 0.3, exhaustRecovery: 15 }
        },
        item:  { medkit: { healTime: 2000, moveTolerance: 1.5 } },
        level: 0
    }
}

// ============================================================
//  SHOP — PRIX
// ============================================================

var PRIX_ITEMS = {
    "Bread":           75,
    "Apple":           50,
    "Speed Potion":    200,
    "Speed Potion II": 280,
}

// ============================================================
api.broadcastMessage("[GAME] #6 loot.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 6ème
//  Logique QTE · Click · Effets items · Spawn loot
// ============================================================

var playerInputs = {}
var activeQTEs   = {}

// ============================================================
//  EFFETS ITEMS
// ============================================================

applyItemEffect = (playerId, itemName, effect) => {
    if (!effect) return

    if (effect.hunger !== undefined)
        changeHunger(playerId, effect.hunger, itemName)

    if (effect.mental !== undefined) {
        mentalHealth[playerId] = Math.min(100, (mentalHealth[playerId] || 0) + effect.mental)
        lowMental[playerId] = false
    }

    if (effect.mentalFull === true) {
        mentalHealth[playerId]   = 100
        lowMental[playerId]      = false
        lowMentalTimer[playerId] = 0
        stage[playerId]          = 0
    }

    if (effect.medkit) {
        if (healingPlayers[playerId]) return

        mentalHealth[playerId] = Math.min(100, (mentalHealth[playerId] || 0) + 25)
        lowMental[playerId] = false

        var pos = api.getPosition(playerId)
        healingPlayers[playerId] = {
            startTime: Date.now(),
            duration:  HEAL_TIME,
            tolerance: MOVE_TOLERANCE,
            startPos:  [...pos],
            lastSound: 0
        }
    }

    if (effect.message) {
        message(playerId, effect.message, "white", 4, itemName, 100)
    }
}

_clickWithItem = (playerId) => {
    var held = api.getHeldItem(playerId)
    if (!held) return

    if (held.name === "") {
        
        return
    }
    var config = ITEM_CONFIG[held.name]
    var effect = held.customAttributes?.effect || config?.effect
    if (!effect) return

    api.removeItemName(playerId, held.name, 1)
    applyItemEffect(playerId, held.name, effect)
}

// ============================================================
//  LOOT — HELPERS
// ============================================================

getRandomFromTable = (table) => {
    var total = table.reduce((sum, l) => sum + l.chance, 0)
    var rand  = Math.random() * total
    var cumulative = 0
    for (var loot of table) {
        cumulative += loot.chance
        if (rand <= cumulative) return loot.item
    }
    return null
}

getRandomTable = (tables) => {
    var total = tables.reduce((sum, t) => sum + t.weight, 0)
    var rand  = Math.random() * total
    var cumulative = 0
    for (var t of tables) {
        cumulative += t.weight
        if (rand <= cumulative) return t.name
    }
    return tables[0].name
}

_spawnLootFromTables = (data, tables, count) => {
    for (var i = 0; i < count; i++) {
        var tableName
        if (typeof tables[0] === "string") {
            tableName = tables[Math.floor(Math.random() * tables.length)]
        } else {
            tableName = getRandomTable(tables)
        }

        var table = LOOT_TABLES[tableName]
        if (!table) continue

        var loot = getRandomFromTable(table)
        if (!loot) continue

        api.createItemDrop(
            data.x + 0.5, data.y + 1, data.z + 0.5,
            loot[0], 1, true,
            {
                customDisplayName: loot[1],
                customDescription: loot[2],
                customAttributes:  loot[3]
            },
            1000 * 5 * 60,
            data.playerId
        )
    }
}

_defaultBlockSuccess = (data, config) => {
    if (config.lootTables)
        _spawnLootFromTables(data, config.lootTables, config.lootCount ? config.lootCount() : 1)
    if (config.replaceWith)
        api.setBlock(data.x, data.y, data.z, config.replaceWith)
}

// ============================================================
//  QTE — FIN
// ============================================================

onPlayerFinishQTE = (playerId, qteId, result) => {
    var data = activeQTEs[qteId]
    if (!data) return

    var config = LOOT_BLOCKS[data.block]
    if (!config) { delete activeQTEs[qteId]; return }

    try {
        if (result) {
            if (typeof config.onSuccess === "function")
                config.onSuccess(data)
            else
                _defaultBlockSuccess(data, config)
            api.playSound(playerId, "pickUp", 1, 0.9)
        } else {
            if (typeof config.onFail === "function")
                config.onFail(data)
            api.playSound(playerId, "bassattack", 1, 1)
        }
    } finally {
        delete activeQTEs[qteId]
    }
}

// ============================================================
//  INTERACTIONS — CLICK
// ============================================================
var compteur = 0;

_handleClickLvl3 = (playerId, x, y, z, block) => {
    if (block === "Hyper Compressed Messy Stone") {
        compteur += 1;
        api.setBlock(x, y, z, "Engraved Diorite");
        api.broadcastMessage("Compteur : " + compteur);
    }

    if (block === "Engraved Stone" && compteur >= 5) {
        api.setBlockRect([x-1, y+1, z-2], [x-2, y-1, z-2], "Air");
        compteur = 0;
        S.wait(() => {
            var next = (currentLevel % 5) + 1
            startLevel(next)
            return
        }, 80)
    }
}

_clickOnBlock = (playerId, block, x, y, z) => {
    _handleClickLvl3(playerId, x, y, z, block)
    const held = api.getHeldItem(playerId)

    if (held) {
        if (block === "Potato Block" && held.name === "Maple Ladder") {
            S.wait(() => {
                var next = (currentLevel % 5) + 1
                startLevel(next)
                return true
            }, 20)
        } else if (held.name === "Maple Ladder") {
            api.sendMessage(playerId, [
                { str: "You have to find the ",                  style: { color: "gray" } },
                { str: "exit",                                   style: { color: "lime" } },
                { str: " to use the Exit Ladder\nand click on the ", style: { color: "gray" } },
                { str: "good block (Potato Block)",              style: { color: "gold" } },
                { str: ".",                                      style: { color: "gray" } },
            ])
            return true
        }
    }
    if (block === "Block of Moonstone") {
        api.setBlock(x,y,z, "Iron Chest|meta|rot4")
        api.setCanChangeBlock(playerId, x, y, z);
        var data = api.getBlockData(x, y, z);
        if (!data) data = {persisted: {shared: {},chestStr: '[]'}};
        if (!data.persisted) data.persisted = {};
        if (!data.persisted.shared) data.persisted.shared = {};
        data.persisted.shared.ownerDbId = "";
        data.persisted.shared.passkeyLastUpdated = Date.now();
        data.persisted.passkey = String(password);
        
        api.setBlockData(x, y, z, data);
    }
    
    if (api.hasActiveQTE(playerId)) return false

    var config = LOOT_BLOCKS[block]
    if (!config || !config.qte) return false

    var params = Object.assign({}, config.qte.params || {})

    var qteId = api.addQTE(playerId, {
        type:       config.qte.type,
        parameters: params
    })

    if (!qteId) return false

    activeQTEs[qteId] = { playerId, block, x, y, z }
    return true
}

_clickOnEntity = (playerId, targetId) => {
    if (!targetId) return
    var name = api.getEntityName(targetId)
    if (name === "The Seller") boughtShopHeld(playerId)
}

onPlayerClick = (playerId, isAlt, x, y, z, block, targetId) => {
    _clickOnEntity(playerId, targetId)
    if (!_hasAnyFlag(playerId)) return
    const usedBlock = _clickOnBlock(playerId, block, x, y, z)
    if (usedBlock) return
    if (api.hasActiveQTE(playerId)) return
    _clickWithItem(playerId)
}

onPlayerAttemptOpenChest = (playerId, x, y, z, isMoon, isIron) => {
    if (isIron) {
        api.closeChestForPlayer(playerId)
        S.wait(() => {
            var next = (currentLevel % 5) + 1
            startLevel(next)
            return;
        }, 80)
    }
}

// ============================================================
api.broadcastMessage("[GAME] #5 data_loot.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 5ème
//  DATA : Tables de loot · Blocs interactifs · Config items
// ============================================================

// ============================================================
//  LOOT TABLES
// ============================================================

var LOOT_TABLES = {

    basic: [
        { item: ["Bread",         "Bread",      "A simple bread.\nRestores some hunger.\n Click with it to use.",        {}], chance: 10 },
        { item: ["Apple",         "Apple",      "A crisp apple.\nRestores hunger.\n Click with it to use.",              {}], chance: 15 },
        { item: ["Brown Mushroom","Backshroom", "A mushroom from the backrooms.\n Click with it to use.",                {}], chance: 15 },
    ],

    medical: [
        { item: ["White Carpet",  "Bandage",      "Heals some mental health.\n Click with it to use.", {}], chance: 25 },
        { item: ["Bone Meal",     "Antiseptic",   "Heals mental health.\n Click with it to use.",      {}], chance: 20 },
        { item: ["Milk Potion",   "Almond Water", "Keeps you sane.\n Click with it to use.",           {}], chance: 40 },
    ],

    materials: [
        { item: ["Iron Fragment",     "Scrap",  "Useful materials.\nUse it in crafts.",          {}], chance: 25 },
        { item: ["Maple Wood Planks", "Planks", "Sturdy wood.\nUse it in crafts.",               {}], chance: 13 },
        { item: ["Stick",             "Stick",  "A wood stick!\nUse it in crafts.",              {}], chance: 10 },
        { item: ["Dangling Rope",     "Rope",   "Some rope to attach things.\nUse it in crafts.",{}], chance: 20 },
    ],

    bags: [
        { item: ["Brown Paintball", "Small Bag", "More space.\n You should drop it after getting it.",      { space: 3, used: false }], chance: 15 },
        { item: ["Brown Paintball", "Huge Bag",  "Even more space.\n You should drop it after getting it.", { space: 6, used: false }], chance: 10 },
    ],

    guns: [
        { item: ["M1911|RequiresAmmo",   "M1911",   "Basic gun.",    {}], chance: 17 },
        { item: ["Deagle|RequiresAmmo",  "Deagle",  "Basic gun.",    {}], chance: 15 },
        { item: ["Block-19|RequiresAmmo","Block-19", "Basic gun.",   {}], chance: 15 },
        { item: ["SKAR|RequiresAmmo",    "SKAR",    "Advanced gun.", {}], chance: 11 },
        { item: ["M16|RequiresAmmo",     "M16",     "Advanced gun.", {}], chance: 11 },
        { item: ["FMR|RequiresAmmo",     "FMR",     "Advanced gun.", {}], chance: 11 },
        { item: ["AK-47|RequiresAmmo",   "AK-47",   "Advanced gun.", {}], chance: 11 },
        { item: ["Ammo",                 "Ammo",    "Some ammo.",    {}], chance: 40 },
    ],
}

// ============================================================
//  LOOT BLOCKS
// ============================================================

var _qteBasicLoot = {
    lootTables: [
        { name: "medical",   weight: 45 },
        { name: "basic",     weight: 50 },
        { name: "materials", weight: 35 },
        { name: "bags",      weight: 13 }
    ],
    lootCount: () => Math.floor(Math.random() * 8) + 1,
}

var LOOT_BLOCKS = {

    "Crate": {
        qte: {
            type: "precisionBar",
            params: {
                speed: 0.2, successZoneSize: 0.1,
                label: [{ str: "Click to loot", style: { color: "#d4cfa5", fontSize: "60px" } }],
                icon: "Crate"
            }
        },
        ..._qteBasicLoot,
        replaceWith: "Maple Wood Planks",
        onFail: (data) => { api.setBlock(data.x, data.y, data.z, "Maple Wood Planks") }
    },

    "Beacon": {
        qte: {
            type: "precisionBar",
            params: {
                speed: 0.25, successZoneSize: 0.08,
                label: [{ str: "Click to loot", style: { color: "#d4cfa5", fontSize: "60px" } }],
                icon: "Beacon"
            }
        },
        ..._qteBasicLoot,
        replaceWith: "Chiseled Block of Quartz",
        onFail: (data) => { api.setBlock(data.x, data.y, data.z, "Chiseled Block of Quartz") }
    },

    "_Inactive Radar Back": {
        qte: {
            type: "precisionBar",
            params: {
                speed: 0.25, successZoneSize: 0.08,
                label: [{ str: "Click to loot", style: { color: "#d4cfa5", fontSize: "60px" } }],
                icon: "_Inactive Radar Back"
            }
        },
        ..._qteBasicLoot,
        replaceWith: "Iron Ore",
        onFail: (data) => { api.setBlock(data.x, data.y, data.z, "Iron Ore") }
    },

    "Sponge": {
        qte: {
            type: "gravityBar",
            params: {
                progressStartValue: 35, catchZoneSize: 0.15,
                moverSpeed: 1, moverErraticness: 0.8,
                gravity: 2, riseSpeed: 1.5,
                progressGainPerSecond: 12, progressDrainPerSecond: 5,
                canFail: true,
                description: [{ str: "Hold to open!" }],
                icon: "Sponge"
            }
        },
        lootTables: ["medical", "materials", "basic"],
        lootCount:  () => Math.floor(Math.random() * 6) + 2,
        replaceWith: "Water",
        onFail: (data) => { api.setBlock(data.x, data.y, data.z, "Water") }
    },

    "Brown Mushroom": {
        qte: {
            type: "progressBar",
            params: {
                progressStartValue: 55, progressDecreasePerTick: .9,
                progressPerClick: 10, canFail: true,
                description: [{ str: "Click to loot", style: { color: "#d4cfa5", fontSize: "60px" } }],
                clickIcon: "Brown Mushroom", scale: 3
            }
        },
        onSuccess: (data) => {
            var drops = Math.floor(Math.random() * 3)
            for (var i = 0; i <= drops; i++) {
                api.createItemDrop(
                    data.x + 0.5, data.y + 1, data.z + 0.5,
                    "Brown Mushroom", 1, true,
                    { customDisplayName: "Backshroom", customDescription: "A weird but good mushroom" },
                    1000 * 5 * 60,
                    data.playerId
                )
            }
            api.setBlock(data.x, data.y, data.z, "Air")
        }
    },

    "Empty Spawner Block": {
        qte: {
            type: "progressBar",
            params: {
                progressStartValue: 0, progressDecreasePerTick: 0.14,
                progressPerClick: 3, canFail: false,
                description: [{ str: "Click to repare the generator", style: { color: "lightgray", fontSize: "55px" } }],
                clickIcon: "Empty Spawner Block", scale: 3
            }
        },
        onSuccess: (data) => {
            api.sendMessage(data.playerId, "Generator repared!", { color: "lightgray" })
            api.sendMessage(data.playerId, "Elevator's password is: " + password, { color: "lightgray" })
        }
    },

    "Red Concrete": {
        qte: {
            type: "progressBar",
            params: {
                progressStartValue: 1, progressDecreasePerTick: 0.004,
                progressPerClick: 100 / 5, canFail: true,
                description: [{ str: "Click to close the door", style: { color: "white", fontSize: "55px" } }],
                clickIcon: "Empty Spawner Block", scale: 3
            }
        },
        onSuccess: (d) => {
            api.setBlock(d.x, d.y, d.z, "Lime Concrete")
            api.setBlockRect([d.x-2, d.y-1, d.z], [d.x-3, d.y+2, d.z], "Block of Iron")
        }
    },

    "Lime Concrete": {
        qte: {
            type: "progressBar",
            params: {
                progressStartValue: 1, progressDecreasePerTick: 0.004,
                progressPerClick: 100 / 7, canFail: true,
                description: [{ str: "Click to open the door", style: { color: "white", fontSize: "55px" } }],
                clickIcon: "Empty Spawner Block", scale: 3
            }
        },
        onSuccess: (d) => {
            api.setBlock(d.x, d.y, d.z, "Red Concrete")
            api.setBlockRect([d.x-2, d.y-1, d.z], [d.x-3, d.y+1, d.z], "Air")
            api.setBlockRect([d.x-2, d.y+2, d.z], [d.x-3, d.y+2, d.z], "Gray Concrete Slab|meta|rot1|top")
        }
    }
}

// ============================================================
//  ITEM CONFIG
// ============================================================

var ITEM_CONFIG = {

    // — FOOD —
    "Brown Mushroom":  { effect: { hunger: 11 } },
    "Apple":           { effect: { hunger: 16 } },
    "Bread":           { effect: { hunger: 20 } },

    // — MENTAL / SANITY —
    "White Carpet":    { effect: { mental: 25,      message: "You feel a little better" } },
    "Bone Meal":       { effect: { mentalFull: 55,  message: "You feel better"          } },
    "Milk Potion":     { effect: { mentalFull: true, message: "You feel really good"    } },

    // — HEAL —
    "Medkit":          { effect: { medkit: true } },

    // — BAGS —
    "Brown Paintball": { effect: null },

    // — MATERIALS —
    "Iron Fragment":     { effect: null },
    "Maple Wood Planks": { effect: null },
    "Stick":             { effect: null },
    "Dangling Rope":     { effect: null },

    // — GUNS —
    "M1911|RequiresAmmo":    { effect: null },
    "Deagle|RequiresAmmo":   { effect: null },
    "Block-19|RequiresAmmo": { effect: null },
    "SKAR|RequiresAmmo":     { effect: null },
    "M16|RequiresAmmo":      { effect: null },
    "FMR|RequiresAmmo":      { effect: null },
    "AK-47|RequiresAmmo":    { effect: null },
    "Ammo":                  { effect: null },
}


// ============================================================
api.broadcastMessage("[GAME] #4 stat.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 4ème
//  Stamina · Hunger · Mental Health · Médkit · Chat nametag · Tutoriel
// ============================================================

// ============================================================
//  STATE
// ============================================================

var playerHunger = {}
var staminaData  = {}
var playerFlags  = {}  // { [id]: { stamina, hunger, mental } }
var tickCounter  = 0

setPlayerFlag = (playerId, flag, value) => {
    if (!playerFlags[playerId])
        playerFlags[playerId] = { stamina: false, hunger: false, mental: false }
    if (flag === "all") {
        playerFlags[playerId].stamina = value
        playerFlags[playerId].hunger  = value
        playerFlags[playerId].mental  = value
    } else {
        playerFlags[playerId][flag] = value
    }
}

_hasAnyFlag = (playerId) => {
    var f = playerFlags[playerId]
    return f && (f.stamina || f.hunger || f.mental)
}

// ============================================================
//  STAMINA
// ============================================================

createStamina = () => ({
    value:        MAX_STAMINA,
    isExhausted:  false,
    isRunning:    false,
    lastJumpTick: 0
})

onPlayerJump = (id) => {
    if (!staminaData[id]) staminaData[id] = createStamina()
    var stats = staminaData[id]
    stats.value = Math.max(0, stats.value - 1)
    stats.lastJumpTick = tickCounter
}

// ============================================================
//  HUNGER DISPLAY
// ============================================================

updateHungerDisplay = (playerId) => {
    var hunger = playerHunger[playerId] || 0
    api.progressBarUpdate(playerId, hunger / HUNGER_MAX, 1)
}

changeHunger = (playerId, change, withItem) => {
    var before = playerHunger[playerId] || 0
    var after  = Math.min(HUNGER_MAX, before + change)
    playerHunger[playerId] = after
    message(playerId, "+" + (after - before) + " food", "white", 4, withItem, 100)
    updateHungerDisplay(playerId)
    return after
}

// ============================================================
//  MENTAL HEALTH
// ============================================================

var mentalHealth   = {}
var stage          = {}
var lowMental      = {}
var lowMentalTimer = {}

initMentalHealth = (playerId) => {
    mentalHealth[playerId]   = 100
    stage[playerId]          = 0
    lowMental[playerId]      = false
    lowMentalTimer[playerId] = 0
}

mentalHealthTick = (playerId, optionsCache) => {
    var f = playerFlags[playerId]
    if (!f || !f.mental) {
        // Nettoyer si le flag vient d'être désactivé
        optionsCache.middleTextLower = ""
        return
    }

    if (mentalHealth[playerId] == null) initMentalHealth(playerId)

        mentalHealth[playerId] = Math.max(0, mentalHealth[playerId] - 0.1)
        var m = mentalHealth[playerId]

        if (m <= 70 && stage[playerId] < 1) {
            stage[playerId] = 1
            message(playerId, "You feel strange...", "gray")
            api.playSound(playerId, "horrorAccent1", 1, 1)
        }
        if (m <= 50 && stage[playerId] < 2) {
            stage[playerId] = 2
            message(playerId, "Something is wrong...", "yellow")
            api.playSound(playerId, "horrorAccent1", 1, 1)
        }
        if (m <= 30 && stage[playerId] < 3) {
            stage[playerId] = 3
            lowMental[playerId] = true
            message(playerId, "Low Mental Health...", "red")
            api.playSound(playerId, "horrorAccent1", 1, 1)
        }
        if (m <= 10 && stage[playerId] < 4) {
            stage[playerId] = 4
            message(playerId, "YOU ARE LOSING YOUR MIND", "red")
            api.playSound(playerId, "horrorMaleDrone", 1, 1)
        }

        if (lowMental[playerId]) {
            lowMentalTimer[playerId] += 1
            if (lowMentalTimer[playerId] > 30 && stage[playerId] === 4) {
                lowMentalTimer[playerId] = 0
                var dmg = Math.floor((30 - m) / 5) + 1
                damage(playerId, dmg)
            }
        }

    optionsCache.middleTextLower = [
        { str: "Mental: " + Math.floor(m), style: { color: "#989764" } }
    ]
}

// ============================================================
//  MÉDKIT
// ============================================================

var healingPlayers = {}

updateMedkits = (playerId, optionsCache) => {
    var now = Date.now()
    // Check if the player is currently healing
    if (!healingPlayers[playerId]) return

    var data = healingPlayers[playerId]

    if (!api.playerIsInGame(playerId)) {
        delete healingPlayers[playerId]
        return
    }

    var currentPos = api.getPosition(playerId)
    var moved =
        Math.abs(currentPos[0] - data.startPos[0]) > MOVE_TOLERANCE ||
        Math.abs(currentPos[1] - data.startPos[1]) > MOVE_TOLERANCE ||
        Math.abs(currentPos[2] - data.startPos[2]) > MOVE_TOLERANCE

    if (moved) {
        message(playerId, "❌ Healing interrupted (moved)", "red", 2)
        delete healingPlayers[playerId]
        return
    }

    if (now - data.lastSound > 500) {
        data.lastSound = now
        api.playSound(playerId, "drink", 1, 1)
    }

    if (now - data.startTime >= HEAL_TIME) {
        damage(playerId, -50)
        api.removeItemName(playerId, "Medkit", 1)
        message(playerId, "✅ Healed!", "green")
        api.playSound(playerId, "eat1", 1, 1)
        delete healingPlayers[playerId]
    }
}

// ============================================================
//  TICK STAMINA + HUNGER
// ============================================================
tickStat = (playerId, optionsCache) => {
    tickCounter++
    var id = playerId
    var f  = playerFlags[id]
    if (!f || !f.stamina) {
        optionsCache.speedMultiplier = 1
        optionsCache.crosshairText   = ""
        return
    }

    var stats = staminaData[id]
    if (!stats) stats = staminaData[id] = createStamina()

    var isSprinting = (tickCounter - (stats.lastJumpTick || 0)) <= 2

    if (!isSprinting)
        stats.value = Math.min(MAX_STAMINA, stats.value + REGEN_RATE)

    var percent = stats.value / MAX_STAMINA

    if (stats.value <= 0)               stats.isExhausted = true
    if (stats.value >= EXHAUST_RECOVER) stats.isExhausted = false

    var speedMultiplier = stats.isExhausted
        ? MIN_SPEED
        : isSprinting
            ? Math.max(1.65, 2 * percent)
            : 1

    optionsCache.speedMultiplier = speedMultiplier

    // Hunger update for the current player
    var fHunger = playerFlags[playerId]
    if (!fHunger || !fHunger.hunger) return

    if (tickCounter % 10 === 0)
        updateHungerDisplay(playerId)

    if (tickCounter % 2 === 0)
        optionsCache.crosshairText = Math.floor(staminaData[playerId]?.value || 0) + " "

    if (tickCounter % 40 === 0) {
        playerHunger[playerId] -= HUNGER_DECAY
        if (playerHunger[playerId] < 0) playerHunger[playerId] = 0
        if (playerHunger[playerId] === 0)
            damage(playerId, DAMAGE_ON_EMPTY)
    }
}

onPlayerFinishChargingItem = (playerId, used, itemName) => {
    if (!used) return
    api.giveItem(playerId, itemName)
}

// ============================================================
//  TUTORIEL
// ============================================================

var playerInTutorial = {}

startTutorial = (pId) => {
    playerInTutorial[pId] = true
    setPlayerFlag(pId, "all", true)
    applyGameParams(GAME_MODES.tutorial)
    playerHunger[pId] = HUNGER_MAX
    staminaData[pId]  = createStamina()
    initMentalHealth(pId)
    api.setClientOptions(pId, {
        useInventory: true, showProgressBar: true,
        middleTextUpper: "", middleTextLower: "",
        cameraTint: [0, 0, 0, 0], speedMultiplier: 1
    })
    updateHungerDisplay(pId)
    api.setPosition(pId, LEVEL_SPAWN[0])
}

endTutorial = (pId) => {
    playerInTutorial[pId] = false
    setPlayerFlag(pId, "all", false)
    delete playerHunger[pId]
    delete staminaData[pId]
    api.clearInventory(pId)

    if (playerClientOptionsCache[pId]) {
        playerClientOptionsCache[pId].middleTextLower  = ""
        playerClientOptionsCache[pId].middleTextUpper  = ""
        playerClientOptionsCache[pId].crosshairText    = ""
        playerClientOptionsCache[pId].speedMultiplier  = 1
    }

    api.setClientOptions(pId, {
        showProgressBar:  false,
        speedMultiplier:  1,
        cameraTint:       [0, 0, 0, 0],
        middleTextLower:  "",
        middleTextUpper:  "",
        crosshairText:    "",
    })
    api.setPosition(pId, 0, 0, 0)
    message(pId, "Tutorial complete!", "green", 4)
}

// ============================================================
api.broadcastMessage("[GAME] #3 data_stat.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 3ème
//  DATA : Recettes de craft · Config stamina · Config faim · Config médkit
// ============================================================

// ============================================================
//  RECIPES
// ============================================================

var recipes = [
    {
        name: "Medkit",
        requires: [
            { items: ["White Carpet"], amt: 3 },
            { items: ["Bone Meal"],    amt: 2 }
        ]
    },
    {
        name: "Iron Hoe",
        requires: [
            { items: ["Iron Fragment"], amt: 3 },
            { items: ["Stick"],         amt: 1 },
            { items: ["Dangling Rope"], amt: 2 }
        ]
    },
    {
        name: "Maple Ladder",
        requires: [
            { items: ["Maple Wood Planks"], amt: 4 },
            { items: ["Stick"],             amt: 2 },
            { items: ["Dangling Rope"],     amt: 4 }
        ]
    }
]

// ============================================================
//  STAMINA CONFIG
// ============================================================

var MAX_STAMINA     = 100
var DRAIN_RATE      = 0.7
var REGEN_RATE      = 0.9
var MIN_SPEED       = 0.3
var EXHAUST_RECOVER = 10

// ============================================================
//  HUNGER CONFIG
// ============================================================

var HUNGER_MAX      = 100
var HUNGER_DECAY    = 1
var DAMAGE_ON_EMPTY = 5

// ============================================================
//  MÉDKIT CONFIG
// ============================================================

var HEAL_TIME      = 3000
var MOVE_TOLERANCE = 0.1


// ============================================================
api.broadcastMessage("[GAME] #2 utils.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 2ème
//  Utilitaires globaux · Stats d'items
// ============================================================

// ============================================================
//  UTILITAIRES GLOBAUX
// ============================================================

message = (playerId, text, color, time, icon, speed) => {
    color = color || "white"
    time  = time  || 3
    speed = speed || 0
    var content = []
    if (icon !== false && icon !== undefined)
        content.push({ icon: icon, style: { fontSize: "30px", color: color } })
    content.push({ str: text, style: { fontSize: "30px", color: color } })
    api.sendFlyingMiddleMessage(playerId, content, speed, time * 1000)
}

damage = (id, dmg) => {
    var pos = api.getPosition(id)
    if (api.getHealth(id) !== null)
        api.applyHealthChange(id, -dmg)
    if (api.getHealth(id) < 1)
        spawnDeadBody(pos)
}

setMobDefaults = (mobType, settings) => {
    for (var key in settings)
        api.setDefaultMobSetting(mobType, key, settings[key])
}

setTargetedPlayerSettingsForEveryoneMulti = (playerId, settings, isIncluded) => {
    if (isIncluded === undefined) isIncluded = true
    for (var key in settings)
        api.setTargetedPlayerSettingForEveryone(playerId, key, settings[key], isIncluded)
}

// ============================================================
//  ITEM STATS
// ============================================================

var ITEMS_STATS = {
    "Milk Potion": {
        displayName:   "Almond Water",
        description:   "An amazing drink that calms your mind.\nKeeps you from losing grip on reality.",
        altActionable: false,
        eatHealAmt:    0,
    },
    "Bread": {
        displayName:   "Bread",
        description:   "A simple bread.\nRestores some hunger and heals.",
        altActionable: false,
        eatHealAmt:    0,
    },
    "Maple Wood Planks": {
        displayName:  "Planks",
        description:  "Sturdy wooden planks.\nCollect enough to craft a ladder and climb out.",
    },
    "Apple": {
        displayName:   "Apple",
        description:   "A crisp apple found in this endless maze.\nRestores hunger and a bit of life.",
        altActionable: false,
        eatHealAmt:    0,
    },
    "Brown Paintball": {
        displayName:  "Bag",
        description:  "A bag to have more space.",
    },
    "Iron Fragment": {
        displayName:  "Scrap",
        description:  "Some useful materials.",
    },
    "Stick": {
        displayName:  "Stick",
        description:  "A wood stick!!!",
    },
    "Dangling Rope": {
        displayName:  "Rope",
        description:  "Some rope to attach things.",
    },
    "Bone Meal": {
        displayName:  "Antiseptic",
        description:  "Heals some mental health. Can be used to craft a medkit.",
    },
    "White Carpet": {
        displayName:  "Bandage",
        description:  "Heals some health. Can be used to craft a medkit.",
    },
    "Maple Ladder": {
        displayName:  "Exit Ladder",
        description:  `Click on "Potato Block" with it to leave this level,\nare you ready?`,
    },
    "Medkit": {
        displayName:  "Medkit",
        description:  "Heal a lot of health.",
    },
    "Iron Hoe": {
        displayName:  "Crowbar",
        description:  "Can be used to unlock locked doors or chests.",
    },
}

setItemsStats = function*(id) {
    for (var itemId in ITEMS_STATS) {
        yield S.sleep(7)
        var stats = ITEMS_STATS[itemId]
        for (var stat in stats)
            api.setItemStat(id, itemId, stat, stats[stat])
    }
}

// ============================================================
api.broadcastMessage("[GAME] #1 camera.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 1er
//  Effets caméra : tilt · bob · tint · blocage temporaire
// ============================================================

cameraPlayerData          = {}
cameraEffectsEnabled      = {}
cameraEffectsBlockedUntil = {}
cameraWarningTint         = {}

// Enable for everyone at load
api.getPlayerIds().forEach(id => cameraEffectsEnabled[id] = true)

var MAX_TILT               = 0.12
var TILT_DECAY             = 0.9
var TURN_SENSITIVITY       = 1.5
var TURN_THRESHOLD         = 0.004
var BOB_FREQUENCY          = 0.8
var BOB_AMPLITUDE          = 0.014
var BOB_VERTICAL_AMPLITUDE = 0.3
var BOB_VERTICAL_SMOOTHING = 0.84
var WALK_THRESHOLD         = 0.52
var SPRINT_MULTIPLIER      = 1.4

var systemTick = 0

var _resetCamData = (d) => {
    d.lastHeading        = null
    d.currentTilt        = 0
    d.currentVerticalBob = 0
    d.bobPhase           = 0
}

updateCameraEffects = (pId, optionsCache) => {
    systemTick++
    // No need to iterate over players here, as the coroutine will call this for each player.
    // The pId is passed as an argument.

    var d = cameraPlayerData[pId]
    if (!d) {
        d = cameraPlayerData[pId] = {
            lastHeading: null, currentTilt: 0,
            bobPhase: 0, currentVerticalBob: 0
        }
    }

    // TINT
    var tint = cameraWarningTint[pId]
    if (tint) {
        if (systemTick >= tint.endTick) {
            delete cameraWarningTint[pId]
            optionsCache.cameraTint = null
        } else {
            var total    = Math.max(1, tint.endTick - tint.startTick)
            var progress = (systemTick - tint.startTick) / total
            var alpha    = progress <= 0.5
                ? tint.maxAlpha * (progress / 0.5)
                : tint.maxAlpha * ((1 - progress) / 0.5)
            optionsCache.cameraTint = [tint.r, tint.g, tint.b, alpha]
            _resetCamData(d)
            return
        }
    }

    // BLOCK
    if ((cameraEffectsBlockedUntil[pId] || 0) > systemTick) {
        _resetCamData(d)
        return
    }

    var facing  = api.getPlayerFacingInfo(pId)
    var heading = facing.moveHeading

    if (cameraEffectsEnabled[pId] === false) {
        d.lastHeading = heading
        return
    }

    // TILT
    var targetTilt = 0
    if (d.lastHeading !== null) {
        var diff = heading - d.lastHeading
        while (diff > Math.PI)  diff -= 2 * Math.PI
        while (diff < -Math.PI) diff += 2 * Math.PI
        if (Math.abs(diff) > TURN_THRESHOLD)
            targetTilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, -diff * TURN_SENSITIVITY))
    }
    d.currentTilt = d.currentTilt * TILT_DECAY + targetTilt * (1 - TILT_DECAY)
        var currentPos = api.getPosition(pId)
        var speed = 0
        if (d.lastPos) {
            var dx = currentPos[0] - d.lastPos[0]
            var dz = currentPos[2] - d.lastPos[2]
            speed = Math.sqrt(dx * dx + dz * dz) * 20 // Approx vitesse par tick
        }
        d.lastPos = currentPos

        var bobRoll    = 0
        var targetVBob = 0

        if (speed > WALK_THRESHOLD) {
            var mult = speed > 5 ? SPRINT_MULTIPLIER : 1
            d.bobPhase += speed * BOB_FREQUENCY * 0.05
            var s      = Math.sin(d.bobPhase)
            bobRoll    = s * BOB_AMPLITUDE * mult
            targetVBob = Math.abs(s) * BOB_VERTICAL_AMPLITUDE * mult
        } else {
            d.bobPhase = 0
        }

        d.currentVerticalBob =
            d.currentVerticalBob * BOB_VERTICAL_SMOOTHING +
            targetVBob * (1 - BOB_VERTICAL_SMOOTHING)

        optionsCache.cameraRoll = d.currentTilt + bobRoll
        // optionsCache.playerPose n'est pas supporté via setClientOptions pour le balancement
        d.lastHeading = heading
}

enableCameraEffects = (pId) => {
    cameraEffectsEnabled[pId] = true
    cameraPlayerData[pId] = cameraPlayerData[pId] || {}
    _resetCamData(cameraPlayerData[pId])
    api.setPlayerPose(pId, "standing", [0, 0, 0])
    api.setClientOptions(pId, { cameraRoll: 0, cameraRollTransitionMs: 50 })
}

disableCameraEffects = (pId) => {
    cameraEffectsEnabled[pId] = false
    cameraPlayerData[pId] = cameraPlayerData[pId] || {}
    _resetCamData(cameraPlayerData[pId])
    api.setPlayerPose(pId, "standing", [0, 0, 0])
    api.setClientOptions(pId, { cameraRoll: 0, cameraRollTransitionMs: 50 })
}

toggleCameraEffects = (pId) => {
    return cameraEffectsEnabled[pId]
        ? (disableCameraEffects(pId), false)
        : (enableCameraEffects(pId), true)
}

startCameraWarningTint = (pId, duration, maxAlpha, r, g, b) => {
    cameraWarningTint[pId] = {
        startTick: systemTick,
        endTick:   systemTick + Math.max(1, duration || 10),
        maxAlpha:  maxAlpha || 0.35,
        r: r ?? 0.08, g: g ?? 0.08, b: b ?? 0.08
    }
}

blockCameraEffectsTemporarily = (pId, ticks) => {
    cameraEffectsBlockedUntil[pId] =
        Math.max(cameraEffectsBlockedUntil[pId] || 0, systemTick + (ticks || 8))
    if (api.playerIsInGame(pId)) {
        api.setPlayerPose(pId, "standing", [0, 0, 0])
        api.setClientOptions(pId, { cameraRoll: 0, cameraRollTransitionMs: 50 })
    }
}

cleanupCameraPlayer = (pId) => {
    delete cameraPlayerData[pId]
    delete cameraEffectsEnabled[pId]
    delete cameraEffectsBlockedUntil[pId]
    delete cameraWarningTint[pId]
}


// ============================================================
api.broadcastMessage("[GAME] #8 lobby.js loaded", {fontWeight: 300, color: "gray"}); //  —  Chargé en 8ème
//  Shop · Inventaire · Corps mort · Intro · Lobby · startGame
// ============================================================

var playerMode = {}

// ============================================================
//  HELPERS
// ============================================================

setMobDefaults = (mobType, settings) => {
    for (var key in settings)
        api.setDefaultMobSetting(mobType, key, settings[key])
}

setTargetedPlayerSettingsForEveryoneMulti = (playerId, settings, isIncluded = true) => {
    for (var key in settings)
        api.setTargetedPlayerSettingForEveryone(playerId, key, settings[key], isIncluded)
}

// ============================================================
//  APPLY GAME PARAMS
// ============================================================

applyGameParams = (params) => {
    if (params.stats?.hunger) {
        var h = params.stats.hunger
        if (h.max    !== undefined) HUNGER_MAX      = h.max
        if (h.decay  !== undefined) HUNGER_DECAY    = h.decay
        if (h.damage !== undefined) DAMAGE_ON_EMPTY = h.damage
    }
    if (params.stats?.stamina) {
        var s = params.stats.stamina
        if (s.max             !== undefined) MAX_STAMINA     = s.max
        if (s.drain           !== undefined) DRAIN_RATE      = s.drain
        if (s.regen           !== undefined) REGEN_RATE      = s.regen
        if (s.minSpeed        !== undefined) MIN_SPEED       = s.minSpeed
        if (s.exhaustRecovery !== undefined) EXHAUST_RECOVER = s.exhaustRecovery
    }
    if (params.item?.medkit) {
        var m = params.item.medkit
        if (m.healTime      !== undefined) HEAL_TIME      = m.healTime
        if (m.moveTolerance !== undefined) MOVE_TOLERANCE = m.moveTolerance
    }
}

// ============================================================
//  SHOP
// ============================================================

getGoldCoin = (playerId) => {
    if (api.getPlayerDbValue(playerId, "money") === null)
        api.setPlayerDbValue(playerId, "money", 0)
    return api.getPlayerDbValue(playerId, "money") || 0
}

setGoldCoin = (playerId, amount) => {
    if (amount < 0) amount = 0
    api.setPlayerDbValue(playerId, "money", amount)
}

addGoldCoin = (playerId, amount) => setGoldCoin(playerId, getGoldCoin(playerId) + amount)

getShopItem = (playerId, itemName, amount) => {
    amount = amount || 1
    api.giveItem(playerId, itemName, amount, {
        customDescription: "An item of the shop\n\nNot Bought",
        customAttributes:  { isBought: false }
    })
    message(playerId, "The seller: \u201cSo you take this...\u201d\n\n\n", "cyan", 4)
}

boughtShopHeld = (playerId) => {
    var item = api.getHeldItem(playerId)
    if (!item) return
    if (item.customAttributes && item.customAttributes.isBought === true) return

    var price = PRIX_ITEMS[item.name] * item.amount || 0
    if (price === 0) {
        message(playerId, "The seller: \u201cYou have to hold an item to buy it!!\u201d", "yellow")
        return
    }

    var gold = getGoldCoin(playerId)
    if (gold < price) {
        message(playerId, "The seller: \u201cYou\u2019re too poor, you can\u2019t buy this\u201d\n\n\n", "red", 4)
        message(playerId, "The seller: \u201cYou have only " + gold + "/" + price + "\u201d\n\n\n\n\n", "orange", 4)
        return
    }

    addGoldCoin(playerId, -price)
    var slot = api.getSelectedInventorySlotI(playerId)
    api.setItemSlot(playerId, slot, item.name, item.amount, {
        customDisplayName: item.customDisplayName,
        customDescription: item.customDescription + "\n\n Bought item!",
        customAttributes:  { isBought: true }
    })
    message(playerId, "The seller: \u201cThanks for the " + price + " gold! Hehehe\u201d\n\n\n\n", "yellow")
    api.playSound(playerId, "cashRegister", 1, 1)
}

var _sellerSpawnPos = [-3.5, 25, -7.5]

_haveLessThanMobIn = (mobType, pos1, pos2, amount) => {
    var ids   = api.getEntitiesInRect(pos1, pos2)
    var count = 0
    for (var e of ids) {
        if (api.getEntityType(e) === mobType) count++
    }
    return count < amount
}

trySpawnSeller = (playerId = api.getPlayerIds()[0]) => {
    if (!_haveLessThanMobIn("NPC", [25, 30, 17], [-14, 22, -19], 2)) return
    var sellerId = api.attemptSpawnMob("NPC",
        _sellerSpawnPos[0], _sellerSpawnPos[1], _sellerSpawnPos[2], {
        name: "The Seller", variation: "leo",
        physicsOpts: { collidesEntities: false }
    })
    api.setMobAiState(sellerId, "idle", null)
    api.passifyHostility(sellerId, playerId)
}

enterShop = (playerId) => {
    api.setPosition(playerId, [-10.5, 25, -6.5])
    message(playerId, "The seller: \u201cWelcome to my shop, take what you need and take your time.\nYou\u2019re safe here ...probably\u201d\n\n\n", "gray", 3)
    trySpawnSeller()
}

exitShop = (playerId) => {
    var caught = false
    for (var i = 0; i < 38; i++) {
        var item = api.getItemSlot(playerId, i)
        if (!item) continue
        if (item.customAttributes && item.customAttributes.isBought === false) {
            if (Math.random() < 0.5) {
                api.setItemSlot(playerId, i, null, 0)
                addGoldCoin(playerId, -500)
                message(playerId, "The seller: \u201cYou really think you can steal me?!\u201d\n\n", "red")
                caught = true
            }
        }
    }
    if (!caught)
        message(playerId, "The seller: \u201cSee you later, if you have more money for me\u201d\n:)\n\n", "green")
    api.setPosition(playerId, [-18.5, 25, -6.5])
}

// ============================================================
//  INVENTAIRE — Slots verrouillés + Sacs
// ============================================================

onPlayerMoveInvenItem = (playerId, fromIdx) => {
    var item = api.getItemSlot(playerId, fromIdx) || null
    if (item && item.attributes && item.attributes.customDisplayName === "Locked Slot")
        return "preventChange"
}

onPlayerDropItem = (playerId, x, y, z, itemName, itemAmount, fromIdx) => {
    var item = api.getItemSlot(playerId, fromIdx) || null
    if (item && item.attributes && item.attributes.customDisplayName === "Locked Slot")
        return "preventDrop"
}

lockInventorySlots = (playerId, slots) => {
    var totalSlots = 46
    if (slots <= 0) return
    if (slots > totalSlots) slots = totalSlots
    var start = totalSlots - slots
    for (var i = start; i < totalSlots; i++) {
        api.setItemSlot(playerId, i, "Empty Spawner Block", 1, {
            customDisplayName: "Locked Slot",
            customDescription: "You need a bag to unlock more slots."
        }, true)
    }
}

unlockSlot = (playerId, amount) => {
    var totalSlots = 46
    var unlocked   = 0
    for (var i = 10; i < 34; i++) {
        if (unlocked >= amount) break
        var item = api.getItemSlot(playerId, i) || null
        if (item && item.attributes && item.attributes.customDisplayName === "Locked Slot") {
            api.setItemSlot(playerId, i, "Air", 0, {}, true)
            unlocked++
        }
    }
}

onPlayerPickedUpItem = (playerId, itemName, amount) => {
    if (itemName !== "Brown Paintball") return
    for (var i = 0; i < 45; i++) {
        var item = api.getItemSlot(playerId, i)
        if (!item || item.name !== "Brown Paintball") continue
        var custom = item.attributes?.customAttributes
        if (!custom || custom.used === true) continue
        var space = custom.space
        if (space > 0) {
            unlockSlot(playerId, space)
            api.setItemSlot(playerId, i, "Brown Paintball", 1, {
                customDisplayName: item.attributes.customDisplayName,
                customDescription: item.attributes.customDescription,
                customAttributes:  { space, used: true }
            })
        }
    }
}

// ============================================================
//  CORPS MORT
// ============================================================

spawnDeadBody = (pos) => {
    var npcId = api.attemptCreateMeshEntity("Person", {
        size: 1, pose: "sleeping", textures: { head: "zombie" }
    }, "Sleeping NPC")
    if (!npcId) return
    api.setPosition(npcId, pos[0], pos[1] - 1.49, pos[2])
    S.wait(() => {
        setTargetedPlayerSettingsForEveryoneMulti(npcId, {
            nameTagInfo:   { content: [], subtitle: [] },
            overlayColour: "#FFFF00"
        }, true)
        api.updateEntityNodeMeshAttachment(npcId, "HeadMesh", "BloxdBlock",
            { blockName: "Black Concrete", size: 0.65, meshOffset: [0, 0, 0] },
            [0, 0.26, -0.01], [0, 0, 0])
        api.updateEntityNodeMeshAttachment(npcId, "TorsoNode", "BloxdBlock",
            { blockName: "Yellow Concrete Slab", size: 0.85, meshOffset: [0, 0, 0] },
            [0, 1, -0.1], [Math.PI / 2, 0, 0])
    }, 2)
}

onMobKilledPlayer = (attacker, victim, damageDealt, item) => {
    spawnDeadBody(api.getPosition(victim))
}

// ============================================================
//  INTRO COROUTINE
// ============================================================

defaultStats = function*(id) {
    yield S.sleep(4)
    api.setPosition(id, 0, 0, 0)
    yield S.sleep(1)
    api.setMaxPlayers(2, 4)
    yield S.sleep(1)

    api.setClientOptions(id, {
        useInventory: false, showProgressBar: false, maxAuraLevel: 0,
        RightInfoText: "", music: "Slow-Motion-Bensound",
        cameraTint: [0, 0, 0, 1], lightingOverride: true,
        skyLightColourOverride: "#ffffff", jumpAmount: 0,
        walkingSpeed: 3.5, runningSpeed: 3.5,
        middleTextUpper: "", middleTextLower: "",
        skyBox: "space_red", cantChangeError: "",
        hideCoordinates: true, usePlayAgainButton: true,
        secsToRespawn: 0, showKillfeed: false, crosshairText: "",
        showChatBubbles: true, useRespawnButton: false
        
    });

    yield S.sleep(2)
    api.removeItemCraftingRecipes(id, null);
    yield S.sleep(1)

    for (var r of recipes) {
        yield S.sleep(1)
        api.editItemCraftingRecipes(id, r.name, [{
            requires: r.requires, produces: 1,
            onCraftedAura: 0, isStarterRecipe: true
        }]);
    }

    yield S.sleep(1)
    setMobDefaults("NPC", {
        chaseRadius: 9999, territoryRadius: 9999,
        hostilityRadius: 9999, stoppingRadius: 0.45, attackDamage: 999
    });
    yield S.sleep(1)

    setTargetedPlayerSettingsForEveryoneMulti(id, {
        nameTagInfo:   { content: [], subtitle: [] },
        overlayColour: "#FFFF00"
    });
    yield S.sleep(1)

    api.updateEntityNodeMeshAttachment(id, "HeadMesh", "BloxdBlock",
        { blockName: "Black Concrete", size: 1.8, meshOffset: [0, 2, 0] },
        [0, 0.9, 0.05], [0, 0, 0]);
    yield S.sleep(1)

    api.updateEntityNodeMeshAttachment(id, "TorsoNode", "BloxdBlock",
        { blockName: "Yellow Concrete Slab", size: 0.75, meshOffset: [0, 0, 0] },
        [0, 1, -0.1], [Math.PI / 2, 0, 0]);
    yield S.sleep(1)

    api.scalePlayerMeshNodes(id, { HeadMesh: [0.25, 0.25, 0.25] })
    yield S.sleep(1)

    enableCameraEffects(id)
    yield S.sleep(1)

    S.run(setItemsStats(id))
    yield S.sleep(20)

    api.sendFlyingMiddleMessage(id, [
        { str: "\n\n\nWelcome to the ", style: { color: "#8e8744", fontSize: "35px" } },
        { str: "Backrooms",            style: { color: "#d4cfa5", fontSize: "35px" } },
        { str: "...",                  style: { color: "#8e8744", fontSize: "35px" } }
    ], 0, 50 * 80)

    yield S.sleep(80)

    api.setClientOptions(id, {
        cameraTint:      [0, 0, 0, 0],
        middleTextUpper: "",
        middleTextLower: [{ str: "You can start now.", style: { color: "#989764" } }],
        useInventory:    true
    })
    yield S.sleep(1)

    lockInventorySlots(id, 36)
    yield S.sleep(2)

    startLobbySystem()
}

// ============================================================
//  LOBBY
// ============================================================

var lobbySystemStarted = false

startLobbySystem = () => {
    if (lobbySystemStarted) return
    lobbySystemStarted = true

    var START_HARDCORE_ZONE = { min: [-6,  7, -5], max: [-10, 7,  5] }
    var START_ZONE          = { min: [ 6,  7,  5], max: [ 10, 7, -5] }
    var ENTER_SHOP_ZONE     = { min: [-17, 24, -4], max: [-15, 28, -9] }
    var EXIT_SHOP_ZONE      = { min: [-14, 24, -4], max: [-11.5, 28, -9] }

    var lockedMode      = null
    var gameStarted     = false
    var countdownValue  = 10
    var countdownActive = false
    var countdownHandle = null

    var _cdText = () => [
        { str: "⏱ ",               style: { color: "#8e8744" } },
        { str: "" + countdownValue, style: { color: "#00FF00" } },
        { str: " sec",              style: { color: "#8e8744" } }
    ]

    startCountdown = (mode) => {
        if (countdownActive) return
        countdownActive = true
        countdownValue  = 10
        lockedMode      = mode

        countdownHandle = S.loop(() => {
            if (!countdownActive) { countdownHandle.stop(); return }
            api.broadcastSound("pickUp", 1, 1.8)
            countdownValue--

            if (countdownValue <= 0) {
                countdownHandle.stop()
                countdownActive = false
                gameStarted     = true
                api.broadcastSound("ominousBellHit", 1, 1)
                for (var id of api.getPlayerIds()) {
                    api.setClientOption(id, "middleTextLower", [
                        { str: "The game begins!", style: { color: "red" } }
                    ])
                }
                S.wait(() => { lobbyLoop.stop(); startGame(undefined, lockedMode) }, 20 * 6)
            }
        }, 20)
    }

    cancelCountdown = () => {
        if (!countdownActive) return
        countdownActive = false
        if (countdownHandle) countdownHandle.stop()
        countdownHandle = null
    }
 
    var lobbyLoop = S.loop(() => {
        if (gameStarted) return
    
        var players      = api.getPlayerIds()
        var readyPlayers = players.filter(id => !playerInTutorial[id])
        var readyTotal   = readyPlayers.length
    
        for (var id of players) {
            if (S.inZone(api.getPosition(id), ENTER_SHOP_ZONE)) enterShop(id)
            if (S.inZone(api.getPosition(id), EXIT_SHOP_ZONE))  exitShop(id)
            if (playerInTutorial[id]) continue
    
            var inNormal   = S.inZone(api.getPosition(id), START_ZONE)
            var inHardcore = S.inZone(api.getPosition(id), START_HARDCORE_ZONE)
            playerMode[id] = inHardcore ? "hardcore" : inNormal ? "normal" : null
        }
    
        var inZoneIds   = readyPlayers.filter(id => playerMode[id] !== null)
        var count       = inZoneIds.length
        var modes       = inZoneIds.map(id => playerMode[id])
        var allSameMode = count > 0 && modes.every(m => m === modes[0])
        var chosenMode  = allSameMode ? modes[0] : null
    
        for (var id of readyPlayers) {
            var modeLabel = chosenMode === "hardcore"
                ? [{ str: " ☠ HARDCORE", style: { color: "#FF4444" } }]
                : chosenMode === "normal"
                    ? [{ str: " NORMAL", style: { color: "#d4cfa5" } }]
                    : ""
    
            var mixedWarning = count > 0 && !allSameMode
                ? [{ str: "⚠ All players must choose the same mode!", style: { color: "#FFA500" } }]
                : null
    
            api.setClientOption(id, "middleTextUpper", modeLabel)
            api.setClientOption(id, "middleTextLower",
                mixedWarning      ? mixedWarning
                : countdownActive ? _cdText()
                : [{ str: "Waiting...", style: { color: "#989764" } }]
            )
        }
    
        var anyInTuto = players.some(id => playerInTutorial[id])
        if (!anyInTuto && allSameMode && count === readyTotal && readyTotal > 0)
            startCountdown(chosenMode)
        else
            cancelCountdown()
    
    }, 10)

    // ============================================================
    //  START GAME
    // ============================================================

    startGame = (level, params) => {
        var resolvedParams
        if (typeof params === "string")
            resolvedParams = GAME_MODES[params] || GAME_MODES.normal
        else if (params && typeof params === "object")
            resolvedParams = params
        else
            resolvedParams = GAME_MODES.normal

        var resolvedLevel = level !== undefined ? level : (resolvedParams.level ?? 1)
        applyGameParams(resolvedParams)

        playerFlags = {}
        var players = api.getPlayerIds()
        if (resolvedLevel !== 0) api.setMaxPlayers(1, 1)

        for (var id of players) {
            setPlayerFlag(id, "all", true)
            playerHunger[id] = HUNGER_MAX
            api.setClientOptions(id, {
                useInventory: true, middleTextUpper: "", middleTextLower: "",
                showProgressBar: true, cameraTint: [0, 0, 0, 0], speedMultiplier: 1
            })
            api.giveItem(id, "Torch", 1, { customDisplayName: "Flash Light" })
            updateHungerDisplay(id)
        }

        _genPaused = false
        startLevel(resolvedLevel)
    }
}


resetGame = () => {
    // ── 1. Nettoyer les mobs ──────────────────────────────
    resetMobs()  // despawn tous les mobs (défini dans mobs.js)

    // ── 2. Réinitialiser la génération ───────────────────
    _genPaused       = true
    currentLevel     = 0
    _placedChunks    = {}
    _placedChunksKeys= []
    _recentlyQueued  = {}
    _genQueue        = []
    _genPendingLoad  = null

    // ── 3. Réinitialiser l'état lobby ────────────────────
    gameStarted     = false
    countdownActive = false
    countdownValue  = 10
    lockedMode      = null
    if (countdownHandle) { countdownHandle.stop(); countdownHandle = null }

    // ── 4. Remettre chaque joueur au spawn lobby ──────────
    var players = api.getPlayerIds()
    for (var i = 0; i < players.length; i++) {
        var id = players[i]

        // Flags et stats
        setPlayerFlag(id, "all", false)
        playerHunger[id]     = HUNGER_MAX
        staminaData[id]      = createStamina()
        mentalHealth[id]     = 100
        stage[id]            = 0
        lowMental[id]        = false
        lowMentalTimer[id]   = 0
        playerMode[id]       = null
        _mobPositions[id]    = []

        // Flush cache coroutine
        if (playerClientOptionsCache[id]) {
            delete playerClientOptionsCache[id].middleTextLower
            delete playerClientOptionsCache[id].middleTextUpper
            playerClientOptionsCache[id].crosshairText    = ""
            playerClientOptionsCache[id].speedMultiplier  = 1
            playerClientOptionsCache[id].cameraTint       = null
        }

        // Inventaire + UI
        api.clearInventory(id)
        api.setClientOptions(id, {
            useInventory:     false,
            showProgressBar:  false,
            speedMultiplier:  1,
            cameraTint:       [0, 0, 0, 0],
            middleTextUpper:  "",
            middleTextLower:  [{ str: "You can start now.", style: { color: "#989764" } }],
            crosshairText:    "",
            jumpAmount:       1,
        })
        lockInventorySlots(id, 36)
        updateHungerDisplay(id)

        // Téléport lobby + fade in
        api.setClientOptions(id, { cameraTint: [0, 0, 0, 1] })
        api.setPosition(id, 0, 16, 0)
        S.wait(() => {
            api.setClientOptions(id, { cameraTint: [0, 0, 0, 0] })
        }, 40)
    }

    api.setMaxPlayers(2, 4)
    api.broadcastMessage("[GAME] Game reset — back to lobby", { color: "gray", fontWeight: 300 })
}

// ============================================================
api.broadcastMessage("[GAME] #9 data_generation.js loaded", {fontWeight: 300, color: "gray"});
//  DATA : Spawns par niveau · Config génération · Templates de chunks
// ============================================================

// ============================================================
//  SPAWN PAR NIVEAU
// ============================================================

var _genPaused = true

var LEVEL_SPAWN = {
    0: [0,  16,   0],  // tutoriel — pas de génération
    1: [5, -303,  5],
    2: [5, -403,  5],
    3: [5, -500,  5],
    4: [5, -603,  5],
    5: [5, -703,  5]
}

var LEVEL_DEST_CY = {
    1: -10,
    2: -13,
    3: -16,
    4: -19,
    5: -22
}

// ============================================================
//  CONFIG GÉNÉRATION
// ============================================================

var GEN_CHUNK_SIZE   = 32  // taille d'un chunk en blocs
var GEN_CHUNK_RADIUS = 5   // rayon en chunks autour du joueur (grille 11×11)

// ============================================================
//  SPAWN CHUNKS PAR NIVEAU
//
//  Premier chunk placé lors du startLevel — toujours identique,
//  garantit que le sol existe avant que les joueurs arrivent.
//  spawnCx / spawnCz : chunk ID du point de spawn (LEVEL_SPAWN / GEN_CHUNK_SIZE)
//    Level 1 : spawn [5, ?, 5] → chunk [0, 0]
//    Level 2 : spawn [5, ?, 5] → chunk [0, 0]
//    Level 3 : spawn [5, ?, 5] → chunk [0, 0]
//    ...
// ============================================================

var LEVEL_SPAWN_CHUNK = {
    1: { name: "L1-A",  srcPos: [3,  0, 4], spawnCx: 0, spawnCz: 0 },
    2: { name: "L2-A",  srcPos: [3,  0, 6], spawnCx: 0, spawnCz: 0 },
    3: { name: "L3-A",  srcPos: [29, 0, 8], spawnCx: 0, spawnCz: 0 },
    4: { name: "L4-A",  srcPos: [3,  0, 4], spawnCx: 0, spawnCz: 0 },
    5: { name: "L5-A",  srcPos: [3,  0, 4], spawnCx: 0, spawnCz: 0 },
}

// ============================================================
//  FALLBACK PAR NIVEAU
//
//  Chunk utilisé quand aucun template ne satisfait les contraintes WFC.
//  Chaque level a le sien pour rester cohérent visuellement.
// ============================================================

var LEVEL_FALLBACK = {
    1: { name: "__fallback_L1__", srcPos: [3,  0, 4 ] },
    2: { name: "__fallback_L2__", srcPos: [3,  0, 6 ] },
    3: { name: "__fallback_L3__", srcPos: [29, 0, 8 ] },
    4: { name: "__fallback_L4__", srcPos: [3,  0, 10] },
    5: { name: "__fallback_L5__", srcPos: [3,  0, 12] },
}

// ============================================================
//  SYSTÈME DE FACES (WFC-lite)
//
//  Chaque template peut optionnellement avoir un champ `faces` :
//    faces: { north: "A", south: "B", east: "A", west: "B" }
//
//  Règle : si AU MOINS UN template d'un level a `faces`,
//          alors TOUS les templates de ce level doivent en avoir.
//
//  Compatibilité : la face "south" du chunk nord doit égaler
//                  la face "north" du chunk courant, etc.
//
//  Convention :
//    north = cz - 1   south = cz + 1
//    west  = cx - 1   east  = cx + 1
// ============================================================

// ============================================================
//  TEMPLATES DE CHUNKS
//
//  IMPORTANT : srcPos est en CHUNK IDs (pas en coordonnées de blocs)
//  chunk [cx, cy, cz] → coord bloc = [cx*32, cy*32, cz*32]
//
//  levels : niveaux compatibles
//  weight : poids d'apparition (relatif)
//  faces  : optionnel — voir système de faces ci-dessus
// ============================================================

var CHUNK_TEMPLATES = [

    // ── LEVEL 1 — chunks [3→34, 0, 4] ────────────────────
    { name: "L1-A",          levels: [1], weight: 15, srcPos: [3,  0, 4] },
    { name: "L1-B",          levels: [1], weight: 15, srcPos: [4,  0, 4] },
    { name: "L1-C",          levels: [1], weight: 15, srcPos: [5,  0, 4] },
    { name: "L1-D",          levels: [1], weight: 15, srcPos: [6,  0, 4] },
    { name: "L1-E",          levels: [1], weight: 15, srcPos: [9,  0, 4] },
    { name: "L1-F",          levels: [1], weight: 15, srcPos: [10, 0, 4] },
    { name: "L1-G",          levels: [1], weight: 15, srcPos: [11, 0, 4] },
    { name: "L1-H",          levels: [1], weight: 15, srcPos: [12, 0, 4] },
    { name: "L1-I",          levels: [1], weight: 15, srcPos: [13, 0, 4] },
    { name: "L1-J",          levels: [1], weight: 15, srcPos: [14, 0, 4] },
    { name: "L1-K",          levels: [1], weight: 15, srcPos: [15, 0, 4] },
    { name: "L1-L",          levels: [1], weight: 15, srcPos: [16, 0, 4] },
    { name: "L1-M",          levels: [1], weight: 15, srcPos: [18, 0, 4] },
    { name: "L1-N",          levels: [1], weight: 15, srcPos: [19, 0, 4] },
    { name: "L1-O",          levels: [1], weight: 15, srcPos: [20, 0, 4] },
    { name: "L1-P",          levels: [1], weight: 15, srcPos: [21, 0, 4] },
    { name: "L1-Q",          levels: [1], weight: 15, srcPos: [22, 0, 4] },
    { name: "L1-R",          levels: [1], weight: 15, srcPos: [23, 0, 4] },
    { name: "L1-S",          levels: [1], weight: 15, srcPos: [26, 0, 4] },
    { name: "L1-T",          levels: [1], weight: 15, srcPos: [27, 0, 4] },
    { name: "L1-U",          levels: [1], weight: 15, srcPos: [29, 0, 4] },
    { name: "L1-V",          levels: [1], weight: 15, srcPos: [30, 0, 4] },
    { name: "L1-W",          levels: [1], weight: 15, srcPos: [31, 0, 4] },
    { name: "L1-X",          levels: [1], weight: 15, srcPos: [32, 0, 4] },
    // special
    { name: "L1-Hole_A",     levels: [1], weight: 25, srcPos: [7,  0, 4] },
    { name: "L1-Hole_B",     levels: [1], weight: 25, srcPos: [8,  0, 4] },
    { name: "L1-Nature_A",   levels: [1], weight: 15, srcPos: [17, 0, 4] },
    { name: "L1-Base_A",     levels: [1], weight: 14, srcPos: [24, 0, 4] },
    { name: "L1-Maze_A",     levels: [1], weight: 13, srcPos: [25, 0, 4] },
    { name: "L1-FakeExit_A", levels: [1], weight: 10, srcPos: [28, 0, 4] },
    { name: "L1-FakeExit_B", levels: [1], weight: 10, srcPos: [33, 0, 4] },
    { name: "L1-Exit_A",     levels: [1], weight: 14, srcPos: [34, 0, 4] },

    // ── LEVEL 2 ───────────────────────────────────────────
    { name: "L2-A",           levels: [2], weight: 15, srcPos: [3,  0, 6] },
    { name: "L2-B",           levels: [2], weight: 15, srcPos: [4,  0, 6] },
    { name: "L2-Generator_A", levels: [2], weight:  8, srcPos: [5,  0, 6] },
    { name: "L2-C",           levels: [2], weight: 15, srcPos: [6,  0, 6] },
    { name: "L2-D",           levels: [2], weight: 15, srcPos: [7,  0, 6] },
    { name: "L2-E",           levels: [2], weight: 15, srcPos: [8,  0, 6] },
    { name: "L2-F",           levels: [2], weight: 15, srcPos: [9,  0, 6] },
    { name: "L2-Staircase_A", levels: [2], weight:  5, srcPos: [10, 0, 6] },
    { name: "L2-Staircase_B", levels: [2], weight:  5, srcPos: [11, 0, 6] },
    { name: "L2-Staircase_C", levels: [2], weight:  5, srcPos: [12, 0, 6] },
    { name: "L2-Staircase_D", levels: [2], weight:  5, srcPos: [13, 0, 6] },
    { name: "L2-Room_A",      levels: [2], weight: 15, srcPos: [14, 0, 6] },
    { name: "L2-Room_B",      levels: [2], weight: 15, srcPos: [15, 0, 6] },
    { name: "L2-Room_C",      levels: [2], weight: 15, srcPos: [16, 0, 6] },
    { name: "L2-Elevator",    levels: [2], weight: 10, srcPos: [17, 0, 6] },

    // ── LEVEL 3 — Poolrooms [y=0, z=8] ───────────────────
    { name: "L3-A", srcPos: [3,  0, 8], faces: { north: "red",  south: "red",  east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-B", srcPos: [4,  0, 8], faces: { north: "red",  south: "red",  east: "magenta", west: "magenta" }, levels: [3], weight: 10 },
    { name: "L3-C", srcPos: [5,  0, 8], faces: { north: "red",  south: "red",  east: "pink",    west: "pink"    }, levels: [3], weight: 10 },
    { name: "L3-D", srcPos: [6,  0, 8], faces: { north: "lime", south: "lime", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-E", srcPos: [7,  0, 8], faces: { north: "lime", south: "lime", east: "magenta", west: "magenta" }, levels: [3], weight: 10 },
    { name: "L3-F", srcPos: [8,  0, 8], faces: { north: "lime", south: "lime", east: "pink",    west: "pink"    }, levels: [3], weight: 10 },
    { name: "L3-G", srcPos: [9,  0, 8], faces: { north: "blue", south: "blue", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-H", srcPos: [10, 0, 8], faces: { north: "blue", south: "blue", east: "magenta", west: "magenta" }, levels: [3], weight: 10 },
    { name: "L3-I", srcPos: [11, 0, 8], faces: { north: "blue", south: "blue", east: "pink",    west: "pink"    }, levels: [3], weight: 10 },
    { name: "L3-J", srcPos: [12, 0, 8], faces: { north: "red",  south: "lime", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-K", srcPos: [13, 0, 8], faces: { north: "red",  south: "blue", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-L", srcPos: [14, 0, 8], faces: { north: "lime", south: "red",  east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-M", srcPos: [15, 0, 8], faces: { north: "lime", south: "blue", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-N", srcPos: [16, 0, 8], faces: { north: "blue", south: "red",  east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-O", srcPos: [17, 0, 8], faces: { north: "blue", south: "lime", east: "orange",  west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-P", srcPos: [18, 0, 8], faces: { north: "red",  south: "red",  east: "orange",  west: "magenta" }, levels: [3], weight: 10 },
    { name: "L3-Q", srcPos: [19, 0, 8], faces: { north: "red",  south: "red",  east: "orange",  west: "pink"    }, levels: [3], weight: 10 },
    { name: "L3-R", srcPos: [20, 0, 8], faces: { north: "red",  south: "red",  east: "magenta", west: "orange"  }, levels: [3], weight: 10 },
    { name: "L3-S", srcPos: [21, 0, 8], faces: { north: "red",  south: "red",  east: "magenta", west: "pink"    }, levels: [3], weight:  10 },
    { name: "L3-T", srcPos: [22, 0, 8], faces: { north: "red",  south: "red",  east: "pink",    west: "orange"  }, levels: [3], weight:  10 },
    { name: "L3-U", srcPos: [23, 0, 8], faces: { north: "red",  south: "red",  east: "pink",    west: "magenta" }, levels: [3], weight:  10 },
    { name: "L3-V", srcPos: [24, 0, 8], faces: { north: "red",  south: "lime", east: "orange",  west: "magenta" }, levels: [3], weight:  10 },
    { name: "L3-W", srcPos: [25, 0, 8], faces: { north: "red",  south: "lime", east: "orange",  west: "pink"    }, levels: [3], weight:  10 },
    { name: "L3-X", srcPos: [26, 0, 8], faces: { north: "red",  south: "lime", east: "magenta", west: "orange"  }, levels: [3], weight:  10 },
    { name: "L3-Y", srcPos: [27, 0, 8], faces: { north: "red",  south: "lime", east: "magenta", west: "pink"    }, levels: [3], weight:  10 },
    { name: "L3-Z", srcPos: [28, 0, 8], faces: { north: "red",  south: "lime", east: "pink",    west: "orange"  }, levels: [3], weight:  10 },
    { name: "L3-Exit", srcPos: [28, 0, 8], faces: { north: "red",  south: "lime", east: "pink",    west: "orange"  }, levels: [3], weight:  10 },
]


// ============================================================
api.broadcastMessage("[GAME] #10 generation.js loaded", {fontWeight: 300, color: "gray"});
//  Logique WFC · Tick génération · Marqueur Bedrock · Coroutines · Events joueurs
// ============================================================

// ============================================================
//  STATE
// ============================================================

var _deadPlayers = {}
var currentLevel        = 0
var _genDestCY          = -10
var _placedChunks       = {}   // cx|cz → template  (mémoire WFC uniquement)
var _placedChunksKeys   = []   // FIFO pour éviction de _placedChunks
var _recentlyQueued     = {}   // cx|cz → true  (cache court anti-doublon)
var _genQueue           = []   // [{srcChunkPos, destChunkPos, markerPos}]
var _genPendingLoad     = null // {srcChunkPos, destChunkPos, markerPos, state, tick}
var _genTick            = 0
var _genPlayerIdx       = 0
var _loopCounter        = 0
var _coroutinesStarted  = false
var _genPaused          = true

var _playerInGame            = {}
var playerClientOptionsCache = {}
password = null

var PLACED_CHUNKS_MAX  = 300   // éviction FIFO de _placedChunks
var RECENT_QUEUE_LIMIT = 200   // plafond taille _genQueue

// ============================================================
//  HELPERS COORDONNÉES
// ============================================================

_blockToChunkCoord = (b)      => Math.floor(b / GEN_CHUNK_SIZE)
_chunkKey          = (cx, cz) => cx + "|" + cz

// ============================================================
//  MARQUEUR — détection chunk déjà placé
//
//  On lit le coin bas-nord-ouest du chunk destination.
//  "Bedrock"            → déjà placé  ✓
//  "Air" / "Unloaded"   → à générer
// ============================================================

_chunkMarkerPos = (cx, cz) => [
    cx * GEN_CHUNK_SIZE,
    _genDestCY * GEN_CHUNK_SIZE,
    cz * GEN_CHUNK_SIZE
]

_isChunkPlaced = (cx, cz) => {
    var pos = _chunkMarkerPos(cx, cz)
    var b   = api.getBlock(pos[0], pos[1], pos[2])
    return b === "Bedrock"
}

// ============================================================
//  HELPERS WFC
// ============================================================

_levelUsesFaces = (level) => {
    for (var i = 0; i < CHUNK_TEMPLATES.length; i++) {
        var t = CHUNK_TEMPLATES[i]
        if (t.levels.indexOf(level) !== -1 && t.faces) return true
    }
    return false
}

_getConstraints = (cx, cz) => {
    var constraints = {}
    var n = _placedChunks[_chunkKey(cx, cz - 1)]
    if (n?.faces) constraints.north = n.faces.south
    var s = _placedChunks[_chunkKey(cx, cz + 1)]
    if (s?.faces) constraints.south = s.faces.north
    var w = _placedChunks[_chunkKey(cx - 1, cz)]
    if (w?.faces) constraints.west = w.faces.east
    var e = _placedChunks[_chunkKey(cx + 1, cz)]
    if (e?.faces) constraints.east = e.faces.west
    return constraints
}

_pickTemplateWithConstraints = (level, constraints) => {
    var pool = [], totalWeight = 0
    for (var i = 0; i < CHUNK_TEMPLATES.length; i++) {
        var t = CHUNK_TEMPLATES[i]
        if (t.levels.indexOf(level) === -1 || !t.faces) continue
        if (constraints.north !== undefined && t.faces.north !== constraints.north) continue
        if (constraints.south !== undefined && t.faces.south !== constraints.south) continue
        if (constraints.east  !== undefined && t.faces.east  !== constraints.east)  continue
        if (constraints.west  !== undefined && t.faces.west  !== constraints.west)  continue
        pool.push(t); totalWeight += t.weight
    }
    if (pool.length === 0) return null
    var rand = Math.random() * totalWeight, cumul = 0
    for (var j = 0; j < pool.length; j++) {
        cumul += pool[j].weight
        if (rand <= cumul) return pool[j]
    }
    return pool[pool.length - 1]
}

_pickTemplate = (level) => {
    var pool = [], totalWeight = 0
    for (var i = 0; i < CHUNK_TEMPLATES.length; i++) {
        var t = CHUNK_TEMPLATES[i]
        if (t.levels.indexOf(level) !== -1) { pool.push(t); totalWeight += t.weight }
    }
    if (pool.length === 0) return null
    var rand = Math.random() * totalWeight, cumul = 0
    for (var j = 0; j < pool.length; j++) {
        cumul += pool[j].weight
        if (rand <= cumul) return pool[j]
    }
    return pool[pool.length - 1]
}

_selectTemplate = (level, cx, cz) => {
    var fallback = LEVEL_FALLBACK[level] || LEVEL_FALLBACK[1]
    if (_levelUsesFaces(level)) {
        var tpl = _pickTemplateWithConstraints(level, _getConstraints(cx, cz))
        return tpl || fallback
    }
    return _pickTemplate(level) || fallback
}

// ============================================================
//  ENQUEUE — scan chunk par chunk autour du joueur
//
//  • Reset _recentlyQueued uniquement quand queue + pending = vides
//  • Plafond RECENT_QUEUE_LIMIT pour éviter l'accumulation
//  • Éviction FIFO de _placedChunks (max PLACED_CHUNKS_MAX entrées)
// ============================================================

_enqueueAroundPlayer = (playerId) => {
    if (!_playerInGame[playerId]) return
    var pos = api.getPosition(playerId)
    if (!pos) return

    // Reset cache court seulement quand tout est drainé
    if (_genQueue.length === 0 && _genPendingLoad === null) {
        _recentlyQueued = {}
    }

    // Plafond de sécurité
    if (_genQueue.length >= RECENT_QUEUE_LIMIT) return

    var pcx = _blockToChunkCoord(pos[0])
    var pcz = _blockToChunkCoord(pos[2])

    var list = []
    for (var dx = -GEN_CHUNK_RADIUS; dx <= GEN_CHUNK_RADIUS; dx++)
        for (var dz = -GEN_CHUNK_RADIUS; dz <= GEN_CHUNK_RADIUS; dz++)
            list.push([pcx + dx, pcz + dz, Math.abs(dx) + Math.abs(dz)])
    list.sort((a, b) => a[2] - b[2])

    for (var i = 0; i < list.length; i++) {
        if (api.isNearInterrupt()) return
        if (_genQueue.length >= RECENT_QUEUE_LIMIT) return

        var cx  = list[i][0]
        var cz  = list[i][1]
        var key = _chunkKey(cx, cz)

        if (_recentlyQueued[key]) continue
        if (_isChunkPlaced(cx, cz)) continue

        var tpl = _selectTemplate(currentLevel, cx, cz)
        if (!tpl) continue

        // Mémorise pour contraintes WFC + éviction FIFO
        _placedChunks[key] = tpl
        _placedChunksKeys.push(key)
        if (_placedChunksKeys.length > PLACED_CHUNKS_MAX) {
            delete _placedChunks[_placedChunksKeys.shift()]
        }

        var marker = _chunkMarkerPos(cx, cz)
        _genQueue.push({
            srcChunkPos:  [tpl.srcPos[0] * GEN_CHUNK_SIZE, tpl.srcPos[1] * GEN_CHUNK_SIZE, tpl.srcPos[2] * GEN_CHUNK_SIZE],
            destChunkPos: [cx * GEN_CHUNK_SIZE, _genDestCY * GEN_CHUNK_SIZE, cz * GEN_CHUNK_SIZE],
            markerPos:    marker
        })

        _recentlyQueued[key] = true
    }
}

// ============================================================
//  TICK DE GÉNÉRATION
//
//  3 états dans _genPendingLoad :
//    "loading"  → api.getBlock(src)  · attend 3 ticks → "copying"
//    "copying"  → api.copyChunk      · attend 1 tick  → "marking"
//    "marking"  → api.setBlock(Bedrock)               → null
// ============================================================

_genTickFn = () => {
    _genTick++

    // Scan joueur toutes les 10 ticks
    if (_genTick % 10 === 0) {
        var ids = api.getPlayerIds()
        if (ids.length > 0) {
            _genPlayerIdx = _genPlayerIdx % ids.length
            _enqueueAroundPlayer(ids[_genPlayerIdx])
            _genPlayerIdx = (_genPlayerIdx + 1) % ids.length
        }
    }

    eval() // reset unités d'interruption

    // --- Traitement du chunk en cours ---
    if (_genPendingLoad !== null) {
        var p = _genPendingLoad

        if (p.state === "loading" && _genTick - p.tick >= 3) {
            api.copyChunk(p.srcChunkPos, p.destChunkPos)
            p.state = "copying"
            p.tick  = _genTick
            return
        }

        if (p.state === "copying" && _genTick - p.tick >= 1) {
            api.setBlock(p.markerPos[0], p.markerPos[1], p.markerPos[2], "Bedrock")
            _genPendingLoad = null
            return
        }

        return // on attend
    }

    eval()

    // --- Dépile le prochain chunk ---
    if (_genQueue.length === 0) return

    var item = _genQueue.shift()
    api.getBlock(item.srcChunkPos[0], item.srcChunkPos[1], item.srcChunkPos[2])
    _genPendingLoad = {
        srcChunkPos:  item.srcChunkPos,
        destChunkPos: item.destChunkPos,
        markerPos:    item.markerPos,
        state:        "loading",
        tick:         _genTick
    }
}

// ============================================================
//  API PUBLIQUE
// ============================================================

startLevel = (level) => {
    _deadPlayers = {}
    currentLevel         = level
    _placedChunks        = {}
    _placedChunksKeys    = []
    _recentlyQueued      = {}
    _genQueue            = []
    _genPendingLoad      = null
    _genPlayerIdx        = 0
    _genTick             = 0
    _playerInGame        = {}
    
    if (level === 0) {
        var sp = LEVEL_SPAWN[0]
        for (var id of api.getPlayerIds())
            api.setPosition(id, sp[0], sp[1], sp[2])
        return
    }

    _genPaused = false
    _genDestCY = LEVEL_DEST_CY[level] || -10
    
    spawningLoop()
    // ── Spawn chunk prioritaire ────────────────────────────
    //  Enqueue le chunk de spawn EN TÊTE de queue avant tout autre,
    //  garantit que le sol existe quand les joueurs arrivent.
    var spawnTpl = LEVEL_SPAWN_CHUNK[level]
    if (spawnTpl) {
        var scx = spawnTpl.spawnCx
        var scz = spawnTpl.spawnCz
        var skey = _chunkKey(scx, scz)
        _placedChunks[skey] = spawnTpl
        _placedChunksKeys.push(skey)
        _recentlyQueued[skey] = true
        var smarker = _chunkMarkerPos(scx, scz)
        _genQueue.unshift({
            srcChunkPos:  [spawnTpl.srcPos[0] * GEN_CHUNK_SIZE, spawnTpl.srcPos[1] * GEN_CHUNK_SIZE, spawnTpl.srcPos[2] * GEN_CHUNK_SIZE],
            destChunkPos: [scx * GEN_CHUNK_SIZE, _genDestCY * GEN_CHUNK_SIZE, scz * GEN_CHUNK_SIZE],
            markerPos:    smarker
        })
    }

    var spawn = LEVEL_SPAWN[level]
    var ids   = api.getPlayerIds()
    for (var i = 0; i < ids.length; i++) {
        ;(function(pid, lvl) {
            api.setClientOptions(pid, { cameraTint: [0, 0, 0, 1] })
            api.setPosition(pid, spawn[0], spawn[1], spawn[2])
            _playerInGame[pid] = true
            S.wait(() => {
                api.setClientOptions(pid, { cameraTint: [0, 0, 0, 0] })
                message(pid, "Level " + lvl, "#d4cfa5", 4)
            }, 60)
        })(ids[i], level)
    }
}

isGenerating = () => _genQueue.length > 0 || _genPendingLoad !== null
reloadLevel  = ()  => startLevel(currentLevel)

// ============================================================
//  TICK
// ============================================================

tick = () => {
    if (_genPaused || currentLevel === 0 || api.isNearInterrupt()) return
    try { _genTickFn() } catch(e) {
        api.broadcastMessage("[ERR] genTick: " + e, {fontWeight: 300, color: "#ff9d87"})
    }
}

// ============================================================
//  COROUTINE — EFFETS / CAMÉRA / STATS
// ============================================================

function* _effectsCoroutine() {
    yield S.sleep(10)
    while (true) {
        yield S.sleep(1)
        _loopCounter++
        var playerIds = api.getPlayerIds()
        for (var i = 0; i < playerIds.length; i++) {
            var pid = playerIds[i]
            if (!playerClientOptionsCache[pid]) playerClientOptionsCache[pid] = {}

            if (api.isNearInterrupt()) { yield S.sleep(3); continue }
            try { tickStat(pid, playerClientOptionsCache[pid]) } catch(e) { api.log("[ERR] tickStat: " + e); yield S.sleep(2) }

            if (api.isNearInterrupt()) { yield S.sleep(3); continue }
            try { updateCameraEffects(pid, playerClientOptionsCache[pid]) } catch(e) { api.log("[ERR] camEffects: " + e); yield S.sleep(2) }

            if (_loopCounter % 5 === 0) {
                if (api.isNearInterrupt()) { yield S.sleep(3); continue }
                try { mentalHealthTick(pid, playerClientOptionsCache[pid]) } catch(e) { api.log("[ERR] mentalHealth: " + e); yield S.sleep(2) }
            }

            if (_loopCounter % 3 === 0) {
                if (api.isNearInterrupt()) { yield S.sleep(3); continue }
                try { updateMedkits(pid, playerClientOptionsCache[pid]) } catch(e) { api.log("[ERR] updateMedkits: " + e); yield S.sleep(2) }
            }

            var newOptions     = playerClientOptionsCache[pid]
            var changedOptions = {}
            for (var key in newOptions) {
                if (currentLevel === 0 && (key === "middleTextLower" || key === "middleTextUpper")) continue
                changedOptions[key] = newOptions[key]
            }
            api.setClientOptions(pid, changedOptions)
        }
    }
}

// ============================================================
//  PLAYER EVENTS
// ============================================================

var _prevOnPlayerJoin = typeof onPlayerJoin === "function" ? onPlayerJoin : null
onPlayerJoin = (playerId) => {
    playerMode[playerId]       = null
    mentalHealth[playerId]     = 100
    lowMental[playerId]        = false
    lowMentalTimer[playerId]   = 0
    stage[playerId]            = 0
    staminaData[playerId]      = createStamina()
    playerHunger[playerId]     = HUNGER_MAX
    setPlayerFlag(playerId, "all", false)
    playerInTutorial[playerId] = false
    S.run(defaultStats(playerId))
    _mobPositions[playerId] = []
    if (_prevOnPlayerJoin) _prevOnPlayerJoin(playerId)
    if (!_coroutinesStarted) {
        _coroutinesStarted = true
        S.wait(() => {
            S.run(_effectsCoroutine())
            password = Math.floor(Math.random() * 10000).toString().padStart(4, "0")
        }, 40)
    }
}

var _prevOnPlayerLeave = typeof onPlayerLeave === "function" ? onPlayerLeave : null
onPlayerLeave = (playerId) => {
    delete playerMode[playerId]
    delete staminaData[playerId]
    delete playerHunger[playerId]
    delete playerFlags[playerId]
    delete playerInTutorial[playerId]
    if (chatTimers[playerId]) {
        chatTimers[playerId].stop()
        chatTimers[playerId] = null
    }
    chatQueues[playerId] = []
    setChatNametag(playerId, null)
    cleanupCameraPlayer(playerId)
    delete _mobPositions[playerId]
    if (_prevOnPlayerLeave) _prevOnPlayerLeave(playerId)
}


onRespawnRequest = (playerId) => {
    _deadPlayers[playerId] = true

    var allPlayers = api.getPlayerIds()
    var allDead    = allPlayers.every(id => _deadPlayers[id])

    if (allDead && currentLevel !== 0 && !_genPaused) {
        _genPaused = true
        _deadPlayers = {}
        S.wait(() => resetGame(), 60)
    }
}


var fullBlack_mesh = [
  [
    "HeadMesh",
    "Box",
    { texture:"black_concrete", width:0.5, height:0.6, depth:0.5 },
    [0,0.24,0],
    [0,0,0]
  ],
  [
    "TorsoNode",
    "Box",
    { texture:"black_concrete", width:0.61, height:0.63, depth:0.31 },
    [0,0.34,0],
    [0,0,0]
  ],
  [
    "LegLeftMesh",
    "Box",
    { texture:"black_concrete", width:0.35, height:0.9, depth:0.35 },
    [0,-0.37,0],
    [0,0,0]
  ],
  [
    "LegRightMesh",
    "Box",
    { texture:"black_concrete", width:0.35, height:0.9, depth:0.35 },
    [0,-0.37,0],
    [0,0,0]
  ],
  [
    "ArmLeftMesh",
    "Box",
    { texture:"black_concrete", width:0.25, height:0.73, depth:0.25 },
    [0,-0.36,0],
    [0,0,0]
  ],
  [
    "ArmRightMesh",
    "Box",
    { texture:"black_concrete", width:0.25, height:0.73, depth:0.25 },
    [0,-0.36,0],
    [0,0,0]
  ]
];

var smiler_mesh = [
  [
    "HeadMesh",
    "Box",
    { texture:"patterned_glass_yellow", width:0.5, height:0.6, depth:0.5 },
    [0,0.24,0],
    [0,0,0]
  ], /*
  [
    "TorsoNode",
    "Box",
    { texture:"black_concrete", width:0.61, height:0.63, depth:0.31 },
    [0,0.34,0],
    [0,0,0]
  ],
  [
    "LegLeftMesh",
    "Box",
    { texture:"black_concrete", width:0.35, height:0.9, depth:0.35 },
    [0,-0.37,0],
    [0,0,0]
  ],
  [
    "LegRightMesh",
    "Box",
    { texture:"black_concrete", width:0.35, height:0.9, depth:0.35 },
    [0,-0.37,0],
    [0,0,0]
  ],
  [
    "ArmLeftMesh",
    "Box",
    { texture:"black_concrete", width:0.25, height:0.73, depth:0.25 },
    [0,-0.36,0],
    [0,0,0]
  ],
  [
    "ArmRightMesh",
    "Box",
    { texture:"black_concrete", width:0.25, height:0.73, depth:0.25 },
    [0,-0.36,0],
    [0,0,0]
  ]*/
];

function adaptMesh(entityId, MESH) {
    S.wait(()=>{
        for (const mesh of MESH) {
            api.updateEntityNodeMeshAttachment(
                entityId,
                mesh[0],
                mesh[1],
                mesh[2],
                mesh[3],
                mesh[4]
            );
        }
    }, 4)
}

spawnMonster = (monsterType, pos) => {
    var [x,y,z] = pos
    var mobId = api.attemptSpawnMob("Draugr Huntress", x, y, z, {
        playSoundOnSpawn: false
    });
    api.setPlayerOpacity(mobId, 0.001)

    if (monsterType === "smiler" || monsterType === 1) {
        adaptMesh(mobId, smiler_mesh);
        api.log("Smiler?")
    }
    if (monsterType === "black" || monsterType === 2) {
        adaptMesh(mobId, fullBlack_mesh);
        api.log("Black?")
    }
}

// ============================================================
//  TRACKING POSITIONS — spawn monstre après 4 samples
// ============================================================

var _mobPositions  = {}
var _spawningActive = false  // guard contre double S.loop

spawningLoop = () => {
    resetMobs()
    if (_spawningActive) return   // évite un double loop si rappelé
    _spawningActive = true

    S.loop(() => {
        // Sortir si on est en pause ou au lobby/tutoriel
        if (_genPaused || currentLevel === 0) return
        if (api.isNearInterrupt()) return

        if (api.getMobIds().length >= 10) { resetMobs(); return }

        var ids = api.getPlayerIds()
        for (var i = 0; i < ids.length; i++) {
            var id  = ids[i]
            var pos = api.getPosition(id)
            if (!pos) continue

            if (!_mobPositions[id]) _mobPositions[id] = []
            _mobPositions[id].push(pos)

            if (_mobPositions[id].length >= 4) {
                var spawnPos = _mobPositions[id][0]
                _mobPositions[id] = []
                spawnMonster(2, spawnPos)
            }
        }
    }, 240)
}

resetMobs = () => {
    var mobs = api.getMobIds()
    for (var i = 0; i < mobs.length; i++) {
        api.despawnMob(mobs[i])
    }
    _mobPositions = {}  // reset aussi les positions en attente
}
