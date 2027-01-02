-- Harness headless endurecido para PoB2 v0.28.0 via lua51.dll (sem janela, sem rede).
-- Numero que o motor nao der permanece ausente (nil -> null em TS), nunca inventado.
io.stdout:setvbuf("no")

local POB_ROOT = os.getenv("POB_ROOT") or error("POB_ROOT nao definido")
local POB_SRC = os.getenv("POB_SRC") or error("POB_SRC nao definido")
local POB_RUNTIME = os.getenv("POB_RUNTIME") or error("POB_RUNTIME nao definido")
local POB_USER = os.getenv("POB_USER") or error("POB_USER nao definido")

local securityCounters = {
	blockedExec = 0,
	blockedNet = 0,
	blockedWrite = 0,
	blockedRead = 0,
	blockedRequire = 0,
}

local function normPath(p)
	if type(p) ~= "string" or p:find("%z") or p:match("^[/\\][/\\]") then
		return nil
	end
	local s = p:gsub("\\", "/")
	local isAbs = s:match("^[A-Za-z]:/") ~= nil or s:sub(1, 1) == "/"
	if not isAbs then
		s = POB_SRC:gsub("\\", "/") .. "/" .. s
	end
	local drive, rest = s:match("^([A-Za-z]:)(/.*)$")
	if not drive then
		drive = ""
		rest = s
	end
	local parts = {}
	for part in rest:gmatch("[^/]+") do
		if part == ".." then
			if #parts == 0 then return nil end
			parts[#parts] = nil
		elseif part ~= "." and part ~= "" then
			parts[#parts + 1] = part
		end
	end
	return (drive .. "/" .. table.concat(parts, "/")):lower()
end

local ALLOWED_SRC = normPath(POB_SRC)
local ALLOWED_RUNTIME = normPath(POB_RUNTIME)
local ALLOWED_MANIFEST = normPath(POB_ROOT .. "/manifest.xml")

local function isInsideAllowedRead(path)
	local np = normPath(path)
	if not np then return false end
	if np == ALLOWED_MANIFEST then return true end
	if np == ALLOWED_SRC or np:sub(1, #ALLOWED_SRC + 1) == (ALLOWED_SRC .. "/") then return true end
	if np == ALLOWED_RUNTIME or np:sub(1, #ALLOWED_RUNTIME + 1) == (ALLOWED_RUNTIME .. "/") then return true end
	return false
end

os.execute = function() securityCounters.blockedExec = securityCounters.blockedExec + 1 error("blocked: os.execute") end
os.remove = function() securityCounters.blockedWrite = securityCounters.blockedWrite + 1 return nil, "blocked: os.remove" end
os.rename = function() securityCounters.blockedWrite = securityCounters.blockedWrite + 1 return nil, "blocked: os.rename" end
os.tmpname = function() securityCounters.blockedWrite = securityCounters.blockedWrite + 1 error("blocked: os.tmpname") end
io.popen = function() securityCounters.blockedExec = securityCounters.blockedExec + 1 error("blocked: io.popen") end
io.tmpfile = function() securityCounters.blockedWrite = securityCounters.blockedWrite + 1 error("blocked: io.tmpfile") end
io.output = function() securityCounters.blockedWrite = securityCounters.blockedWrite + 1 error("blocked: io.output") end
package.loadlib = function() securityCounters.blockedRequire = securityCounters.blockedRequire + 1 return nil, "blocked: package.loadlib" end

local raw_io_open = io.open
io.open = function(path, mode)
	local m = mode or "r"
	if m:find("[wa+]") then
		securityCounters.blockedWrite = securityCounters.blockedWrite + 1
		return nil, "blocked: write mode"
	end
	if not isInsideAllowedRead(path) then
		securityCounters.blockedRead = securityCounters.blockedRead + 1
		return nil, "blocked: path outside PoB"
	end
	return raw_io_open(path, m)
end

local raw_io_lines = io.lines
io.lines = function(path, ...)
	if path ~= nil and not isInsideAllowedRead(path) then
		securityCounters.blockedRead = securityCounters.blockedRead + 1
		error("blocked: io.lines outside PoB")
	end
	return raw_io_lines(path, ...)
end

package.path = POB_RUNTIME .. "/lua/?.lua;" .. POB_RUNTIME .. "/lua/?/init.lua;./?.lua;" .. package.path
package.cpath = POB_RUNTIME .. "/?.dll;" .. package.cpath

local BLOCKED_MODULES = {
	["lcurl"] = "net", ["lcurl.safe"] = "net",
	["socket"] = "net", ["socket.core"] = "net", ["socket.http"] = "net", ["socket.url"] = "net",
	["ssl"] = "net", ["ltn12"] = "net", ["mime"] = "net", ["mime.core"] = "net",
	["ffi"] = "require", ["debug"] = "require",
}

local raw_require = require
function require(name)
	local key = type(name) == "string" and name:lower() or ""
	local reason = BLOCKED_MODULES[key]
	if reason then
		if reason == "net" then
			securityCounters.blockedNet = securityCounters.blockedNet + 1
		else
			securityCounters.blockedRequire = securityCounters.blockedRequire + 1
		end
		return nil
	end
	return raw_require(name)
end

dofile("_SimpleGraphic.def.lua")
__callbackTable__ = {}
__mainObject__ = nil

function runCallback(name, ...)
	if __callbackTable__[name] then
		return __callbackTable__[name](...)
	elseif __mainObject__ and __mainObject__[name] then
		return __mainObject__[name](__mainObject__, ...)
	end
end

function GetVirtualScreenSize() return 1920, 1080 end
function GetScreenSize() return 1920, 1080 end
function GetScreenScale() return 1.0 end
function GetScriptPath() return POB_SRC end
function GetRuntimePath() return POB_RUNTIME end
function GetUserPath() return POB_USER end
function GetWorkDir() return POB_SRC end
function GetTime() return math.floor(os.clock() * 1000) end
function MakeDir() securityCounters.blockedWrite = securityCounters.blockedWrite + 1 end
function RemoveDir() securityCounters.blockedWrite = securityCounters.blockedWrite + 1 end
function SetWorkDir() end
function ConPrintf(fmt, ...)
	if os.getenv("POB_DEBUG") == "1" then
		io.stderr:write(string.format(fmt, ...) .. "\n")
	end
end
function ConPrintTable() end
function ConExecute() securityCounters.blockedExec = securityCounters.blockedExec + 1 end
function ConClear() end
function SpawnProcess() securityCounters.blockedExec = securityCounters.blockedExec + 1 end
function OpenURL() securityCounters.blockedNet = securityCounters.blockedNet + 1 end
function LaunchSubScript() securityCounters.blockedExec = securityCounters.blockedExec + 1 return 0 end
function AbortSubScript() end
function IsSubScriptRunning() return false end
function NewFileSearch() return nil end
function Deflate(data) return data end
function Inflate(data) return data end

local raw_loadfile = loadfile
function loadfile(path, ...)
	if path ~= nil and not isInsideAllowedRead(path) then
		securityCounters.blockedRead = securityCounters.blockedRead + 1
		return nil, "blocked: loadfile outside PoB"
	end
	return raw_loadfile(path, ...)
end

local raw_dofile = dofile
function dofile(path)
	if path ~= nil and not isInsideAllowedRead(path) then
		securityCounters.blockedRead = securityCounters.blockedRead + 1
		error("blocked: dofile outside PoB")
	end
	return raw_dofile(path)
end

dofile("Launch.lua")
launch.devMode = true
runCallback("OnInit")
runCallback("OnFrame")

if launch.promptMsg then
	error("PoB Init Prompt Error: " .. tostring(launch.promptMsg))
end

-- poe2: PoB 0.28.0 still ignores "100% increased Effect of bonuses gained from Socketed Jewel" on
-- Crystalline Phylactery (node 17788, trees 0_5 and 1_0), caching it as LocalEffect instead of
-- SocketedJewelEffect. Patch only that cached parse entry in memory, so no upstream PoB file is
-- modified, and reprocess node 17788 of 1_0, the only tree already loaded here; 0_5 loads later and
-- reads the patched entry. Trees 0_2 to 0_4 use older words, which PoB does read.
-- Remove once upstream PoB parses this phrasing.
local function patchCrystallinePhylactery()
	if not (modLib and modLib.parseModCache) then
		return
	end
	local line = "100% increased Effect of bonuses gained from Socketed Jewel"
	modLib.parseModCache[line] = {
		{ { name = "SocketedJewelEffect", type = "INC", value = 100, flags = 0, keywordFlags = 0 } },
		nil,
	}
	local tree = launch and launch.main and launch.main.tree and launch.main.tree["1_0"]
	local node = tree and tree.nodes and tree.nodes[17788]
	if node and node.dn == "Crystalline Phylactery" then
		node.unknown = nil
		node.extra = nil
		tree:ProcessStats(node)
		if node.options then
			for _, option in pairs(node.options) do
				if type(option) == "table" and option.dn == "Crystalline Phylactery" then
					option.unknown = nil
					option.extra = nil
					tree:ProcessStats(option)
				end
			end
		end
	end
end
patchCrystallinePhylactery()

-- poe2: PoB 0.28.0 still reads "Minions take 10% of Physical Damage as Lightning Damage" (Greater Rune of Leadership in armour) as
-- damage the minions deal, not as damage they take. Fix only what the parser returns, so no upstream PoB file is modified.
-- Remove once upstream PoB parses this phrasing.
local function patchMinionsTakeAs()
	if not (modLib and modLib.parseMod) then
		return
	end
	local parse = modLib.parseMod
	modLib.parseMod = function(line, ...)
		local mods, extra = parse(line, ...)
		if mods and type(line) == "string" and line:find("^Minions take [%d%.]+%% of %a+ Damage as %a+ Damage$") then
			for _, one in ipairs(mods) do
				local inner = type(one.value) == "table" and one.value.mod or one
				inner.name = inner.name:gsub("DamageAs", "DamageTakenAs")
			end
		end
		return mods, extra
	end
end
patchMinionsTakeAs()

-- poe2: PoB 0.28.0 renamed this base and left it out of its own list of old names, so a build saved before would lose
-- the piece without a word. Do what PoB does for the names it lists. Remove once upstream lists it.
local function keepOldBaseName()
	local bases = data.itemBasesByName
	bases["Runemastered Torment Jacket"] = bases["Runemastered Torment Jacket"] or bases["Runemastered Reckoner Jacket"]
end
keepOldBaseName()

-- poe2: PoB 0.28.0 gave these two names to a second base, with far less ward or evasion, and put it first. A build saved
-- before has the name alone, and meant the only base there was; one saved since then also says the base's id. So the old
-- base comes first only while a build loads. Returns how to put the lists back.
local function oldBasesFirst()
	local kept = {}
	for name, id in pairs({
		["Runemastered Leather Vest"] = "Metadata/Items/Armours/BodyArmours/FourBodyDex1VerisiumUnique1",
		["Runemastered Spiral Wraps"] = "Metadata/Items/Armours/Gloves/FourGlovesDexInt3VerisiumUnique1",
	}) do
		kept[name] = data.itemBasesByName[name]
		local list = { data.itemBases[id] }
		for _, base in ipairs(kept[name]) do
			if base.id ~= id then list[#list + 1] = base end
		end
		data.itemBasesByName[name] = list
	end
	return function()
		for name, list in pairs(kept) do data.itemBasesByName[name] = list end
	end
end

-- poe2: PoB keeps an error of its own for a window that nobody sees here, and goes on with the numbers it had: those of
-- another stage would pass for the ones of this one.
-- Not local: a Lua file has room for no more of those.
function nextFrame()
	local build = launch.main.modes and launch.main.modes["BUILD"]
	local isDue, before = build and build.buildFlag, build and build.calcsTab and build.calcsTab.mainOutput
	launch.promptMsg = nil
	runCallback("OnFrame")
	local problem = launch.promptMsg
	launch.promptMsg = nil
	local isOld = isDue and before and build.calcsTab.mainOutput == before
	if problem and (isOld or problem:find("not enough memory", 1, true)) then error(problem, 0) end
end

local dkjson = require("dkjson")
local function toJson(tbl)
	return dkjson.encode(tbl, { indent = false })
end

-- Retorna o numero finito ou nil (ausente). Jamais inventa 0 para chave inexistente.
local function numOrNil(v)
	if type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge then
		return v
	end
	return nil
end

local function resistBlock(o, elem)
	local val = numOrNil(o and o[elem .. "Resist"])
	local over = numOrNil(o and o[elem .. "ResistOverCap"])
	local missing = numOrNil(o and o["Missing" .. elem .. "Resist"])
	local maxCap = nil
	if val ~= nil and missing ~= nil then
		maxCap = val + missing
	end
	return { value = val, overCap = over, max = maxCap }
end

local state = {
	build = nil,
	undoStack = {},
	savedWeaponSets = {},
}

-- poe2: the app names a skill by its place in the file. With the build open PoB takes out the skills whose piece or
-- passive is gone, and puts them back at the end. So the list follows the file, whatever stage came before.
-- Not local: a Lua file has room for no more of those.
do
	if not common.classes.SkillsTab then LoadModule("Classes/SkillsTab") end
	local class = common.classes.SkillsTab
	local load = class.Load
	class.Load = function(tab, ...)
		local failed = load(tab, ...)
		state.fileMain, state.fileGroups = tab.build.mainSocketGroup, {}
		for id, set in pairs(tab.skillSets) do state.fileGroups[id] = copyTable(set.socketGroupList, true) end
		return failed
	end

	local function isGrantedAgain(group, wanted)
		local one, other = group.gemList[1], wanted.gemList[1]
		return group.source and wanted.source and group.slot == wanted.slot and one and other and one.skillId == other.skillId
	end

	-- The skill of each place, nil for one that is not there now. What the file does not have comes after its last place.
	function skillsByPlace(build)
		local list, file = build.skillsTab.socketGroupList, state.fileGroups[build.skillsTab.activeSkillSetId] or {}
		local places, isTaken = {}, {}
		local function take(matches)
			for place, wanted in ipairs(file) do
				for _, group in ipairs(places[place] and {} or list) do
					if not isTaken[group] and matches(group, wanted) then
						places[place], isTaken[group] = group, true
						break
					end
				end
			end
		end
		take(rawequal)
		take(function(group, wanted) return group.source == wanted.source and isGrantedAgain(group, wanted) end)
		take(isGrantedAgain)
		local last = #file
		for _, group in ipairs(list) do
			if not isTaken[group] then
				last = last + 1
				places[last] = group
			end
		end
		return places, last
	end

	-- Puts the list in that order, with the skill of `main` as the main one, or the next one there. False when it already was.
	function followFile(build, main)
		local list, places, last = build.skillsTab.socketGroupList, skillsByPlace(build)
		local wanted = places[main or 0] or not main and list[build.mainSocketGroup] or nil
		for place = (main or last) + 1, last do wanted = wanted or places[place] end
		for place = math.min(main or 0, last), 1, -1 do wanted = wanted or places[place] end
		local calcs, at, hasChanged = list[build.calcsTab.input.skill_number], 0, false
		for place = 1, last do
			if places[place] then
				at = at + 1
				hasChanged = hasChanged or list[at] ~= places[place]
				list[at] = places[place]
			end
		end
		for index, group in ipairs(list) do
			if group == wanted and build.mainSocketGroup ~= index then
				build.mainSocketGroup, hasChanged = index, true
			end
			if group == calcs then build.calcsTab.input.skill_number = index end
		end
		return hasChanged
	end

	function placeOfMain(build)
		local places, last = skillsByPlace(build)
		for place = 1, last do
			if places[place] and places[place] == build.skillsTab.socketGroupList[build.mainSocketGroup] then return place end
		end
		return build.mainSocketGroup or 1
	end
end

-- poe2: whose damage FullDPS adds up. PoB names a minion's entry "<minion>: <part>".
local function fullDpsSource(env, o)
	local minionNames = {}
	for _, skill in ipairs(env and env.player and env.player.activeSkillList or {}) do
		local data = skill.minion and skill.minion.minionData
		if data and data.name and skill.socketGroup and skill.socketGroup.includeInFullDPS then
			local name = skill.activeEffect.grantedEffect.name
			minionNames[name] = minionNames[name] or {}
			table.insert(minionNames[name], data.name .. ": ")
		end
	end
	local function isMinion(entry)
		for _, prefix in ipairs(minionNames[entry.name] or {}) do
			if (entry.skillPart or ""):sub(1, #prefix) == prefix then return true end
		end
		return false
	end
	local minion, player = false, false
	for _, entry in ipairs(o.SkillDPS or {}) do
		-- An ailment line ("Best Ignite DPS") names its skill in source; one from no skill counts as the player's.
		if isMinion(entry) or (entry.source and minionNames[entry.source]) then
			minion = true
		else
			player = true
		end
	end
	if minion and player then return "mixed" end
	return minion and "minion" or "player"
end

-- poe2: PoB leaves out, without a word, a piece, a gem or a passive it does not know. What the file asks for is read
-- from the file itself, once for each load, to tell what is missing.
local function readAsked(xmlText)
	local asked = { items = {}, worn = {}, trees = {} }
	local root = common.xml.ParseXML(xmlText)
	for _, section in ipairs(root and root[1] or {}) do
		for _, node in ipairs(type(section) == "table" and section or {}) do
			local id = type(node) == "table" and node.attrib and tonumber(node.attrib.id)
			if node.elem == "Item" and id then
				asked.items[id] = true
			elseif node.elem == "ItemSet" and id then
				local worn = {}
				for _, slot in ipairs(node) do
					if slot.elem == "Slot" and slot.attrib.name then worn[slot.attrib.name] = tonumber(slot.attrib.itemId) end
				end
				asked.worn[id] = worn
			elseif section.elem == "Tree" and node.elem == "Spec" then
				local tree = { nodes = {}, jewels = {} }
				for nodeId in (node.attrib.nodes or ""):gmatch("%d+") do tree.nodes[#tree.nodes + 1] = tonumber(nodeId) end
				for _, sockets in ipairs(node) do
					for _, socket in ipairs(sockets.elem == "Sockets" and sockets or {}) do
						if socket.elem == "Socket" and socket.attrib.nodeId then
							tree.jewels[socket.attrib.nodeId] = tonumber(socket.attrib.itemId)
						end
					end
				end
				asked.trees[#asked.trees + 1] = tree
			end
		end
	end
	return asked
end

-- Of the stage in use, and only what is not there now: a piece tried in its place is counted.
local function unrecognised(build)
	local asked, found = state.asked, { pieces = {}, gems = {}, points = {} }
	if not asked then return found end
	local items = build.itemsTab
	local function isLost(id) return id and asked.items[id] and not items.items[id] end
	for name, id in pairs(asked.worn[items.activeItemSetId] or {}) do
		local slot = items.slots[name]
		if isLost(id) and not (slot and items.items[slot.selItemId or 0]) then
			found.pieces[#found.pieces + 1] = { place = name, id = tostring(id) }
		end
	end
	local tree = #asked.trees == #build.treeTab.specList and asked.trees[build.treeTab.activeSpec]
	for _, id in ipairs(tree and tree.nodes or {}) do
		if not build.spec.nodes[id] then found.points[#found.points + 1] = id end
	end
	-- A jewel in a socket the tree did not take counts for nothing, known or not.
	for nodeId, id in pairs(tree and tree.jewels or {}) do
		if build.spec.allocNodes[tonumber(nodeId)] and isLost(id) and not items.items[build.spec.jewels[tonumber(nodeId)] or 0] then
			found.pieces[#found.pieces + 1] = { place = "Jewel " .. nodeId, id = tostring(id) }
		end
	end
	for _, group in ipairs(build.skillsTab.socketGroupList) do
		for _, gem in ipairs(group.enabled and group.gemList or {}) do
			local name = gem.nameSpec or ""
			if gem.enabled and name:match("%S") and not gem.gemData and not gem.grantedEffect
				and not (gem.errMsg or ""):find("cannot be used", 1, true) then
				found.gems[#found.gems + 1] = name
			end
		end
	end
	return found
end

-- poe2: PoB hits with the bare hands when a group has no skill left, as when the person's level does not allow its gem.
-- Nobody chose that. Not local: a Lua file has room for no more of those.
function isPunch(skill)
	return skill ~= nil and skill.activeEffect.grantedEffect.id == "MeleeUnarmedPlayer"
end

-- poe2: what a skill gathers first and gives back as damage. PoB reads none of these, so the number it has for the
-- skill is only of its own hit: true, and not the whole. The day it reads one, that skill is whole here again.
do
	local GIVEN_BACK = {
		"blood_hunt_explosion_%_blood_loss_to_deal_as_life_loss",
		"sword_dash_%_consumed_blood_loss_to_deal_as_life_loss",
		"skill_herald_bleeding_enemies_explode_for_%_blood_loss_as_unscalable_physical_damage",
		"toxic_pustule_max_burst_damage_+%_final_from_stored_poison",
		"poison_vine_arrow_vine_stored_poison_damage_+%_final",
		"plague_burst_%_stored_value_to_deal_as_physical_damage",
		"harbinger_of_madness_additional_damage_from_%_source_enemy_life",
		"warding_steel_maximum_stored_mitigated_physical_damage",
		"leech_bearer_maximum_stored_physical_damage",
		"briarpatch_maximum_stored_physical_damage",
		"serpent_bearer_maximum_stored_poison_damage",
		"herald_of_ash_%_overkill_damage_as_fire_attack_damage",
		"triggered_blood_moon_crystals_physical_damage_equal_to_x_permilliage_of_remaining_bleed_damage",
		"support_haemocrystals_physical_damage_equal_to_%_of_remaining_bleed_damage",
		"support_flame_pillar_fire_damage_equal_to_%_of_remaining_ignite_damage",
		"unique_flame_pillar_fire_damage_equal_to_%_of_remaining_ignite_damage",
		"support_battershout_physical_damage_equal_to_%_of_broken_armour",
		"support_creeping_chill_cold_damage_equal_to_%_ice_crystal_maximum_life",
	}
	local isGivenBack = {}
	for _, stat in ipairs(GIVEN_BACK) do isGivenBack[stat] = true end

	-- "stored": the damage it is used for is not in the number. "zero": there is no number at all.
	local function unknownOf(skill, output)
		if not skill or skill.minion then return nil end
		local effect = skill.activeEffect.grantedEffect
		for _, set in ipairs(effect.statSets or {}) do
			local function isUnread(stat)
				local read = set.statMap and set.statMap[stat]
				return isGivenBack[stat] and not (read and read[1])
			end
			for _, stat in ipairs(set.stats or {}) do if isUnread(stat) then return "stored" end end
			for _, pair in ipairs(set.constantStats or {}) do if isUnread(pair[1]) then return "stored" end end
		end
		local types, flags = effect.skillTypes or {}, skill.activeEffect.statSet and skill.activeEffect.statSet.skillFlags or skill.skillFlags or {}
		local deals = types[SkillType.Damage] or types[SkillType.Hit] or types[SkillType.DamageOverTime]
		return deals and not flags.disable and (numOrNil(output.CombinedDPS) or 0) <= 0 and (numOrNil(output.TotalDPS) or 0) <= 0 and "zero" or nil
	end

	-- What the shown damage leaves out, and of which skill. A sum leaves out what any of its skills does.
	function unknownDamage(env, output)
		local main = env and env.player and env.player.mainSkill
		if not main or shownHerald(output) then return nil end
		if (numOrNil(output.FullDPS) or 0) <= 0 then
			local why = unknownOf(main, output)
			return why, why and main.activeEffect.grantedEffect.name
		end
		for _, skill in ipairs(env.player.activeSkillList) do
			if skill.socketGroup and skill.socketGroup.includeInFullDPS and unknownOf(skill, output) == "stored" then
				return "stored", skill.activeEffect.grantedEffect.name
			end
		end
	end
end

-- poe2: PoB has no number for the explosion of Herald of Chayula, only for the skill that builds the Decay up. This
-- works it out around PoB's own calculation. The damage of the build is the bigger of the two, by the same rule in every
-- calculation, so that no change is measured from one to the other for nothing. Not local: see above.
do
	local DEALS, APPLIES = "skill_deal_X_chaos_damage_per_decay_consumed", "skill_grants_apply_X_decay_on_hit_with_non_herald_attacks"
	local FULL, WAKES = "skill_show_decay_indicator_when_enemies_have_X_decay", "HeraldOfChayulaActivePlayer"
	-- So big that the flat damage of the gear, which is not of the Decay, does not show beside it.
	local PROBE = 1e9
	-- The same the screen asks for: nobody plays outside of them, whatever a file says.
	local LIMITS = { poe2HeraldCycle = { 1, 120 }, poe2HeraldHits = { 0.1, 50 } }
	local REPLACED = { "CombinedDPS", "TotalDPS", "TotalDotDPS", "AverageDamage", "AverageHit", "Speed", "CritChance", "CritMultiplier", "HitChance" }
	local busy = false

	local function setWith(effect, stat)
		for index, set in ipairs(effect and effect.statSets or {}) do
			for _, name in ipairs(set.stats or {}) do if name == stat then return index, set end end
			for _, pair in ipairs(set.constantStats or {}) do if pair[1] == stat then return index, set end end
		end
	end

	local function find(env)
		local herald, wakes
		for _, skill in ipairs(env.player.activeSkillList) do
			local effect = skill.activeEffect.grantedEffect
			if effect.id == WAKES then wakes = skill
			elseif not herald and setWith(effect, DEALS) and setWith(effect, APPLIES) then herald = skill end
		end
		return wakes and herald, wakes
	end

	-- What puts Decay on the target: an attack the person chose. Not a Herald, a minion or the bare strike of a weapon.
	local function applies(skill)
		return skill and not skill.minion and skill.skillTypes[SkillType.Attack] and not skill.skillTypes[SkillType.Herald]
			and skill.activeEffect.grantedEffect.id ~= WAKES and not setWith(skill.activeEffect.grantedEffect, DEALS)
			and not (skill.socketGroup and skill.socketGroup.source == "Default Attack") and not isPunch(skill)
	end

	local function placeOf(build, group)
		for index, one in ipairs(build.skillsTab.socketGroupList) do if one == group then return index end end
	end

	-- The same change, with another skill as the main one and in the weapon set of that one.
	local function measured(calcs, env, group, prepare)
		local override = copyTable(env.override or {}, true)
		override.mainSocketGroup, override.weaponSet = placeOf(env.build, group), nil
		if not override.mainSocketGroup then return nil end
		local wasMain = env.build.mainSocketGroup
		local done, made = pcall(function()
			local new = calcs.initEnv(env.build, "CALCULATOR", override)
			new.triggerSourceCache = {}
			if prepare then prepare(new) end
			calcs.perform(new, true)
			return new
		end)
		env.build.mainSocketGroup = wasMain
		if not done then error(made, 0) end
		return made
	end

	local function perSecond(output)
		local speed, chance = numOrNil(output.HitSpeed) or numOrNil(output.Speed), numOrNil(output.HitChance)
		return speed and speed > 0 and chance and speed * chance / 100 or nil
	end

	local function sourceOf(env, skill, output, decay)
		local increased = calcLib.mod(skill.skillModList, skill.skillCfg, "DecayInflicted")
		return {
			name = skill.activeEffect.grantedEffect.name, group = skill.socketGroup, weaponSet = env.weaponSet,
			increased = increased, perHit = decay * increased, hits = perSecond(output),
			damage = numOrNil(output.CombinedDPS) or 0,
		}
	end

	-- With the Herald itself as the main skill, the attack that puts the most on.
	local function bestSource(calcs, env, decay)
		local best, seen = nil, {}
		for _, skill in ipairs(env.player.activeSkillList) do
			local group = skill.socketGroup
			if group and not seen[group] and applies(skill) then
				seen[group] = true
				local made = measured(calcs, env, group)
				local one = made and applies(made.player.mainSkill) and sourceOf(made, made.player.mainSkill, made.player.output, decay)
				if one and (not best or one.perHit * (one.hits or 0) > best.perHit * (best.hits or 0)) then best = one end
			end
		end
		return best
	end

	local function explosionOf(calcs, env, herald)
		local gem, effect = herald.activeEffect.srcInstance, herald.activeEffect.grantedEffect
		if not gem or not herald.socketGroup then return nil end
		local wasSet, wasPart = gem.statSet, herald.socketGroup.mainActiveSkill
		-- The group also has the skill that sets it off, and which of the two is measured is the group's own choice.
		local at = 1
		for _, skill in ipairs(env.player.activeSkillList) do
			if skill == herald then break end
			if skill.socketGroup == herald.socketGroup then at = at + 1 end
		end
		gem.statSet, herald.socketGroup.mainActiveSkill = { [effect.id] = (setWith(effect, DEALS)) }, at
		local done, made = pcall(measured, calcs, env, herald.socketGroup, function(new)
			local data = new.player.mainSkill.skillData
			data.ChaosMin, data.ChaosMax = PROBE, PROBE
		end)
		gem.statSet, herald.socketGroup.mainActiveSkill = wasSet, wasPart
		if not done then error(made, 0) end
		if not made or made.player.mainSkill.activeEffect.grantedEffect.id ~= effect.id then return nil end
		local output = made.player.output
		return (numOrNil(output.AverageDamage) or 0) / PROBE, made.weaponSet, output
	end

	-- What the person said of their own play, written in the text by the app, for the attack they said it of.
	local function asked(env, name, source)
		local input = env.build.configTab.input
		local value = input.poe2HeraldSkill == source.name and tonumber(input[name])
		return value and value >= LIMITS[name][1] and value <= LIMITS[name][2] and value or nil
	end

	-- Gives the place of the damage to the explosion when it is the bigger, or the only one asked for. Asked again once
	-- the sum of the skills the person chose is known.
	local function settle(output)
		local herald = output.HeraldExplosion
		if not herald then return output end
		for _, name in ipairs(REPLACED) do output[name] = herald.replaced[name] end
		local each, sum = herald.damagePerSecond or 0, #(output.SkillDPS or {}) > 0 and numOrNil(output.FullDPS) or 0
		local own = numOrNil(output.CombinedDPS) or 0
		if own <= 0 then own = numOrNil(output.TotalDPS) or 0 end
		-- What a change is judged by: all of the attack and all of the explosion. The screens never show the two added.
		herald.attack, herald.attackSkill = herald.isOwn and herald.sourceDamage or own, herald.source
		if sum > 0 then
			herald.attack, herald.attackSkill = sum, output.SkillDPS[1].name
			for _, one in ipairs(output.SkillDPS) do if one.name ~= herald.attackSkill then herald.attackSkill = nil break end end
		end
		herald.both = herald.attack + each
		herald.isShown = each > (sum > 0 and sum or own) or (herald.isOwn and sum <= 0)
		if not herald.isShown then return output end
		for _, name in ipairs(REPLACED) do output[name] = herald.shown[name] end
		if #(output.SkillDPS or {}) > 0 then
			output.FullDPS, output.FullDotDPS, output.SkillDPS = each, 0, { { name = herald.name, dps = each, count = 1 } }
		end
		return output
	end

	-- The explosion the damage of these numbers is of; nil while it is of the skill itself.
	function shownHerald(output)
		return output.HeraldExplosion and output.HeraldExplosion.isShown and output.HeraldExplosion or nil
	end

	-- Of what the damage a change is judged by is; nil when the person's sum has several skills.
	function judgedSkill(output, name)
		local herald = output.HeraldExplosion
		if not herald then return name end
		return herald.attackSkill and herald.attackSkill .. " + " .. herald.name or nil
	end

	local function estimate(calcs, env)
		local main, output = env.player.mainSkill, env.player.output
		local herald, wakes = find(env)
		if not herald then return end
		local isOwn = main == herald or main == wakes
		if not isOwn and not applies(main) then return end
		local effect = herald.activeEffect
		local _, set = setWith(effect.grantedEffect, APPLIES)
		local stats, _, dealing = calcLib.buildSkillInstanceStats(effect, effect.grantedEffect, set), setWith(effect.grantedEffect, DEALS)
		local decay = numOrNil(stats[APPLIES]) or 0
		local each = numOrNil(calcLib.buildSkillInstanceStats(effect, effect.grantedEffect, dealing)[DEALS]) or 0
		if decay <= 0 or each <= 0 then return end
		local source
		if isOwn then source = bestSource(calcs, env, decay) else source = sourceOf(env, main, output, decay) end
		if not source then return end
		local scale, weaponSet, exploded = explosionOf(calcs, env, herald)
		if not scale or scale <= 0 then return end
		scale = scale * each

		local own = wakes.activeEffect.grantedEffect.levels[wakes.activeEffect.level]
		local rest = own and own.attackTime and own.attackTime / 1000 or 0
		-- The amount at which the game marks the target as full.
		local full = numOrNil(stats[FULL])
		local hits = asked(env, "poe2HeraldHits", source) or source.hits
		local usual = source.hits and full and math.max(1, math.ceil((full / (source.perHit * source.hits) + rest) * 10) / 10) or nil
		local cycle = asked(env, "poe2HeraldCycle", source) or usual
		local stored = hits and cycle and source.perHit * hits * math.max(0, cycle - rest) or nil
		local explosion = stored and stored * scale or nil
		local perCycle = explosion and explosion / cycle or nil
		local replaced = {}
		for _, name in ipairs(REPLACED) do replaced[name] = output[name] end
		output.HeraldExplosion = {
			name = effect.grantedEffect.name, level = effect.level, source = source.name,
			decay = decay, increased = source.increased, decayPerHit = source.perHit, hitSet = source.weaponSet,
			scale = scale, explosionSet = weaponSet, full = full, rest = rest,
			usualHits = source.hits, usualCycle = usual, hits = hits, cycle = cycle, stored = stored, explosion = explosion,
			damagePerSecond = perCycle, isOwn = isOwn, sourceDamage = source.damage, replaced = replaced,
			attackSpeed = not isOwn and replaced.Speed or nil,
			shown = {
				CombinedDPS = perCycle or 0, TotalDPS = perCycle or 0, TotalDotDPS = 0,
				AverageDamage = explosion, AverageHit = explosion, Speed = cycle and 1 / cycle or nil,
				CritChance = exploded.CritChance, CritMultiplier = exploded.CritMultiplier, HitChance = exploded.HitChance,
			},
		}
		settle(output)
	end

	function countHeraldExplosion(build)
		local calcs = build.calcsTab and build.calcsTab.calcs
		if not calcs then return end
		-- Each build makes PoB define some of these again, on the same table: only those are wrapped again.
		local wrapped = calcs.poe2Wrapped or {}
		calcs.poe2Wrapped = wrapped
		local function wrap(name, make)
			if calcs[name] == wrapped[name] then return end
			wrapped[name] = make(calcs[name])
			calcs[name] = wrapped[name]
		end
		wrap("perform", function(perform)
			return function(env, skipEHP)
				perform(env, skipEHP)
				-- The parts PoB measures on its own skip the toughness, and none of them is a number the app reads.
				if skipEHP or busy or env.mode == "CALCS" then return end
				busy = true
				local done, why = pcall(estimate, calcs, env)
				busy = false
				if not done then error(why, 0) end
			end
		end)
		wrap("buildOutput", function(buildOutput)
			return function(...)
				local env = buildOutput(...)
				settle(env.player.output)
				return env
			end
		end)
		wrap("getMiscCalculator", function(getMiscCalculator)
			return function(...)
				local calc, output = getMiscCalculator(...)
				return function(...) return settle(calc(...)) end, settle(output)
			end
		end)
	end
end

local function extractCalculatedStats(build)
	local o = build.calcsTab and build.calcsTab.mainOutput or {}
	local env = build.calcsTab and build.calcsTab.mainEnv
	local ms = env and env.player and env.player.mainSkill
	-- Always the skill played, also while the damage shown is of the explosion: that name is `herald.name`.
	local mainSkillName = ms and ms.activeEffect and ms.activeEffect.grantedEffect and ms.activeEffect.grantedEffect.name or ""

	local herald = o.HeraldExplosion
	local unknown, unknownSkill = nil, nil

	local allocCount = 0
	if build.spec and build.spec.allocNodes then
		for _ in pairs(build.spec.allocNodes) do allocCount = allocCount + 1 end
	end

	local skills = {}
	for _, sk in ipairs(o.SkillDPS or {}) do
		skills[#skills + 1] = {
			name = tostring(sk.name or ""),
			dps = numOrNil(tonumber(sk.dps)),
			count = tonumber(sk.count) or 1,
		}
	end

	-- poe2: a minion main skill shows the minion's own block, as PoB's sidebar and node comparison do
	-- (Build.lua "Minion:", TreeTab.lua output.Minion). The player's block stays for a minion that deals nothing.
	local function deals(out)
		return (numOrNil(out.CombinedDPS) or 0) > 0
			or (numOrNil(out.TotalDPS) or 0) > 0
			or (numOrNil(out.TotalDotDPS) or 0) > 0
	end
	local minionOut = env and env.minion and o.Minion or nil
	local useMinionOffence = minionOut ~= nil and (deals(minionOut) or not deals(o))
	local off = isPunch(ms) and {} or useMinionOffence and minionOut or o
	if not useMinionOffence and not isPunch(ms) then unknown, unknownSkill = unknownDamage(env, o) end

	return {
		kind = "calculated-now",
		calculatedNow = true,
		pobVersion = tostring(launch.versionNumber or "?"),
		phase = {
			level = numOrNil(build.characterLevel),
			className = build.spec and build.spec.curClassName or "",
			ascendancy = build.spec and build.spec.curAscendClassName or "",
			activeSpec = build.treeTab and build.treeTab.activeSpec or 1,
			activeItemSet = build.itemsTab and build.itemsTab.activeItemSetId or 1,
			activeWeaponSet = ((env and env.weaponSet) or (build.itemsTab and build.itemsTab.activeItemSet and build.itemsTab.activeItemSet.weaponSet) or 1) == 2 and 2 or 1,
			activeSkillSet = build.skillsTab and build.skillsTab.activeSkillSetId or 1,
			activeConfigSet = build.configTab and build.configTab.activeConfigSetId or 1,
			mainSocketGroup = placeOfMain(build),
			mainSkill = mainSkillName,
			allocatedNodeCount = allocCount,
		},
		resources = {
			life = numOrNil(o.Life),
			energyShield = numOrNil(o.EnergyShield),
			mana = numOrNil(o.Mana),
			spirit = numOrNil(o.Spirit),
			spiritReserved = numOrNil(o.SpiritReserved),
			spiritUnreserved = numOrNil(o.SpiritUnreserved),
		},
		attributes = {
			str = numOrNil(o.Str),
			dex = numOrNil(o.Dex),
			int = numOrNil(o.Int),
			reqStr = numOrNil(o.ReqStr),
			reqDex = numOrNil(o.ReqDex),
			reqInt = numOrNil(o.ReqInt),
			-- poe2: the most each one can be with the points nobody told of, while what the other two are asked holds.
			most = attributeFit.most(o),
		},
		resistances = {
			fire = resistBlock(o, "Fire"),
			cold = resistBlock(o, "Cold"),
			lightning = resistBlock(o, "Lightning"),
			chaos = resistBlock(o, "Chaos"),
		},
		defences = {
			totalEhp = numOrNil(o.TotalEHP),
			armour = numOrNil(o.Armour),
			physicalDamageReduction = numOrNil(o.PhysicalDamageReduction),
			evasion = numOrNil(o.Evasion),
			evadeChance = numOrNil(o.EvadeChance),
			physMaxHit = numOrNil(o.PhysicalMaximumHitTaken),
			fireMaxHit = numOrNil(o.FireMaximumHitTaken),
			coldMaxHit = numOrNil(o.ColdMaximumHitTaken),
			lightningMaxHit = numOrNil(o.LightningMaximumHitTaken),
			chaosMaxHit = numOrNil(o.ChaosMaximumHitTaken),
		},
		regeneration = {
			life = numOrNil(o.LifeRegenRecovery),
			energyShield = numOrNil(o.EnergyShieldRegenRecovery),
			mana = numOrNil(o.ManaRegenRecovery),
		},
		offence = {
			damageSource = useMinionOffence and "minion" or "player",
			fullDpsSource = fullDpsSource(env, o),
			fullDps = numOrNil(o.FullDPS),
			combinedDps = numOrNil(off.CombinedDPS),
			totalDps = numOrNil(off.TotalDPS),
			totalDotDps = numOrNil(off.TotalDotDPS),
			fullDotDps = numOrNil(o.FullDotDPS),
			averageHit = numOrNil(off.AverageHit) or (useMinionOffence and numOrNil(off.AverageDamage) or nil),
			speed = numOrNil(off.Speed),
			critChance = numOrNil(off.CritChance),
			critMultiplier = numOrNil(off.CritMultiplier),
			hitChance = numOrNil(off.HitChance),
			skills = skills,
			herald = herald,
			unknown = unknown,
			unknownSkill = unknownSkill,
		},
		chaosImmune = o.ChaosInoculation == true,
		unrecognised = unrecognised(build),
	}
end

local function buildSnapshot(build)
	local equipped = {}
	local itemSet = build.itemsTab and build.itemsTab.itemSets and build.itemsTab.itemSets[build.itemsTab.activeItemSetId]
	if itemSet then
		for slotName, slotData in pairs(itemSet) do
			if type(slotData) == "table" and slotData.selItemId and slotData.selItemId ~= 0 then
				local it = build.itemsTab.items[slotData.selItemId]
				if it then
					equipped[slotName] = {
						id = slotData.selItemId,
						name = it.name or "",
						base = it.baseName or "",
						rarity = it.rarity or "",
					}
				end
			end
		end
	end

	local specs = {}
	if build.treeTab and build.treeTab.specList then
		for i, sp in ipairs(build.treeTab.specList) do
			specs[i] = sp.title or ("Spec " .. tostring(i))
		end
	end

	return {
		ok = true,
		stats = extractCalculatedStats(build),
		specs = specs,
		equipped = equipped,
		undoDepth = #state.undoStack,
		luaMemKB = math.floor(collectgarbage("count")),
	}
end

function api_info()
	return toJson({
		ok = true,
		luaVersion = _VERSION,
		jitVersion = jit and jit.version or "none",
		jitArch = jit and jit.arch or "unknown",
		jitOS = jit and jit.os or "unknown",
		pobVersion = tostring(launch.versionNumber or "?"),
		devMode = launch.devMode and true or false,
		luaMemKB = math.floor(collectgarbage("count")),
		securityCounters = securityCounters,
	})
end

-- poe2: left to itself Lua waits for its memory to double and takes long to go through it: a few stages in a row of a
-- big build took the process to 1.1 GB with 0.2 in use, and what it grew it never gives back to the PC.
-- Not local: a Lua file has room for no more of those.
do
	local MOST_GARBAGE_KB, inUseKB = 160 * 1024, 0
	function tidyMemory(mostGarbageKB)
		if collectgarbage("count") > inUseKB + (mostGarbageKB or MOST_GARBAGE_KB) then
			collectgarbage("collect")
			inUseKB = collectgarbage("count")
		end
	end

	-- All of it at once took 300 ms from whoever had just copied an item: a little before each request does the same.
	local STEPS_FROM_KB, STEPS_MS, STEP_KB = 64 * 1024, 5, 128
	local isCleaning = false
	function tidyInSteps(fromKB, forMs)
		local count = collectgarbage("count")
		if count > inUseKB + 2 * MOST_GARBAGE_KB then
			isCleaning = false
			tidyMemory()
			return false
		end
		isCleaning = isCleaning or count > inUseKB + (fromKB or STEPS_FROM_KB)
		local startedAt = GetTime()
		while isCleaning and GetTime() - startedAt < (forMs or STEPS_MS) do
			if collectgarbage("step", STEP_KB) then
				isCleaning, inUseKB = false, collectgarbage("count")
			end
		end
		return isCleaning
	end
end

function api_tidy()
	tidyInSteps()
	return toJson({ ok = true })
end

-- poe2: while nobody asks for anything. `more` is for the next time, so a request goes in between.
function api_tidy_idle()
	return toJson({ ok = true, more = tidyInSteps(24 * 1024, 20) })
end

function api_gc()
	tidyMemory(24 * 1024)
	return toJson({ ok = true, luaMemKB = math.floor(collectgarbage("count")) })
end

function api_load(xmlText)
	-- A build leaves more garbage than anything else, and on top of what is there it takes memory from the PC.
	tidyMemory(24 * 1024)
	local putBack = oldBasesFirst()
	local ok, res = pcall(function()
		assert(type(xmlText) == "string" and #xmlText > 0, "xml vazio")
		state.undoStack = {}
		state.asked = readAsked(xmlText)
		__mainObject__.main:SetMode("BUILD", false, "BuildImportada", xmlText)
		nextFrame()
		nextFrame()
		local build = __mainObject__.main.modes["BUILD"]
		countHeraldExplosion(build)
		build.buildFlag = true
		nextFrame()
		state.build = build
		state.savedWeaponSets = {}
		if build.itemsTab and build.itemsTab.itemSets then
			for id, iset in pairs(build.itemsTab.itemSets) do
				state.savedWeaponSets[id] = (iset and iset.weaponSet == 2) and 2 or 1
			end
		end
		if followFile(build, state.fileMain) then
			build.buildFlag = true
			nextFrame()
		end
		return buildSnapshot(build)
	end)
	putBack()
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- poe2: the build stays open beside the one loaded next, and comes back as it was: loading it again is what
-- made whoever waited for it wait. PoB keeps the open build in one table, which the next one fills anew;
-- only the controls are emptied and used again.
function api_put_aside()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		state.aside = {
			build = copyTable(build, true),
			undoStack = state.undoStack,
			savedWeaponSets = state.savedWeaponSets,
			asked = state.asked,
			fileGroups = state.fileGroups,
		}
		build.controls = {}
		return { ok = true, luaMemKB = math.floor(collectgarbage("count")) }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

function api_take_back()
	local ok, res = pcall(function()
		local aside = assert(state.aside, "nenhuma build guardada")
		state.aside = nil
		local main = __mainObject__.main
		local build = wipeTable(main.modes["BUILD"])
		for key, value in pairs(aside.build) do build[key] = value end
		main.mode, main.newMode = "BUILD", nil
		state.build, state.undoStack = build, aside.undoStack
		state.savedWeaponSets, state.asked, state.fileGroups = aside.savedWeaponSets, aside.asked, aside.fileGroups
		-- What PoB keeps of its last calculation is of the other build.
		build.buildFlag = true
		nextFrame()
		return { ok = true, luaMemKB = math.floor(collectgarbage("count")) }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- poe2: a swap can take a skill group away, give it back in another place, or turn the person's own group into
-- one that belongs to the piece. So groups are kept with all they hold and put back as they were, in order.
local function keepFields(tbl)
	return { ref = tbl, fields = copyTable(tbl, true) }
end

local function returnFields(kept)
	wipeTable(kept.ref)
	for key, value in pairs(kept.fields) do kept.ref[key] = value end
	return kept.ref
end

local function keepSocketGroups(groups)
	local kept = keepFields(groups)
	kept.groups = {}
	for _, group in pairs(groups) do
		local one = { group = keepFields(group), gemList = keepFields(group.gemList), gems = {} }
		for index, gem in ipairs(group.gemList) do one.gems[index] = keepFields(gem) end
		kept.groups[#kept.groups + 1] = one
	end
	return kept
end

local function returnSocketGroups(kept)
	returnFields(kept)
	for _, one in ipairs(kept.groups) do
		returnFields(one.group)
		returnFields(one.gemList)
		for _, gem in ipairs(one.gems) do returnFields(gem) end
	end
end

local function removedSocketGroups(build)
	return build.skillsTab.skillSets[build.skillsTab.activeSkillSetId].removedSocketGroupList
end

-- poe2: everything one simulated swap can change, taken before it. Undoing only the changed piece is not
-- enough: a two-handed weapon empties the other hand, and removing a passive removes all that hangs from it.
local function takeSnapshot(build)
	local snapshot = { spec = build.spec:CreateUndoState(), slots = {}, itemIds = {} }
	for name, slot in pairs(build.itemsTab.slots) do snapshot.slots[name] = slot.selItemId or 0 end
	for id in pairs(build.itemsTab.items) do snapshot.itemIds[id] = true end
	snapshot.weaponSet = (build.itemsTab.activeItemSet and build.itemsTab.activeItemSet.weaponSet == 2) and 2 or 1
	snapshot.groups = keepSocketGroups(build.skillsTab.socketGroupList)
	snapshot.removedGroups = keepSocketGroups(removedSocketGroups(build))
	snapshot.mainGroup = build.mainSocketGroup or 1
	return snapshot
end

local function restoreSnapshot(build, snapshot)
	local items = build.itemsTab
	build.spec:RestoreUndoState(snapshot.spec)
	for name, id in pairs(snapshot.slots) do
		if items.slots[name] and (items.slots[name].selItemId or 0) ~= id then items.slots[name]:SetSelItemId(id) end
	end
	local added = {}
	for id, item in pairs(items.items) do
		if not snapshot.itemIds[id] then added[#added + 1] = item end
	end
	for _, item in ipairs(added) do items:DeleteItem(item) end
	if items.activeItemSet then items.activeItemSet.weaponSet = snapshot.weaponSet end
	items:PopulateSlots()
	-- Before the frame: PoB then finds every granted group in its place, and creates or drops none.
	returnSocketGroups(snapshot.groups)
	returnSocketGroups(snapshot.removedGroups)
	build.mainSocketGroup = snapshot.mainGroup
	build.buildFlag = true
	nextFrame()
end

-- A swap that fails half way leaves nothing behind.
local function simulate(build, change, isCalculated)
	local snapshot = takeSnapshot(build)
	local ok, err = pcall(function()
		change()
		build.buildFlag = build.buildFlag or not isCalculated
		if build.buildFlag then nextFrame() end
		attributeFit.again(build)
	end)
	if not ok then
		restoreSnapshot(build, snapshot)
		error(err, 0)
	end
	state.undoStack[#state.undoStack + 1] = snapshot
	return buildSnapshot(build)
end

-- poe2: a point of "+5 to any attribute" whose choice nobody told counts as nothing in PoB. Who wears a piece has
-- shown the game what it asks, so these points go where all that is worn and used is met. It is an estimate: only
-- the nodes marked here are ever moved, and never one the file or the person chose.
-- Not a local: this file already has all the ones Lua allows.
attributeFit = {}
do
local FIT_NAMES = { Str = "Strength", Dex = "Dexterity", Int = "Intelligence" }
local FIT_ORDER = { "Str", "Dex", "Int" }
local FIT_SOURCE = "poe2:attributes"

local function unsaidNodes(build, counted)
	local found = {}
	for id, node in pairs(build.spec.allocNodes) do
		local chosen = build.spec.hashOverrides[id]
		if node.isAttribute and (not chosen or chosen.poe2Guess) and not counted[id] then found[#found + 1] = id end
	end
	table.sort(found)
	return found
end

local function guessNodes(build, ids, split)
	local spec, isChanged, at = build.spec, false, 0
	local wanted = {}
	for _, attr in ipairs(FIT_ORDER) do
		for _ = 1, split[attr] or 0 do
			at = at + 1
			if ids[at] then wanted[ids[at]] = FIT_NAMES[attr] end
		end
	end
	for id, chosen in pairs(spec.hashOverrides) do
		if chosen.poe2Guess and not wanted[id] then
			spec.hashOverrides[id], isChanged = nil, true
			if spec.nodes[id] then spec:ReplaceNode(spec.nodes[id], spec.tree.nodes[id]) end
		end
	end
	for id, name in pairs(wanted) do
		local chosen = spec.hashOverrides[id]
		if not chosen or chosen.dn ~= name then
			spec:SwitchAttributeNode(id, spec:GetAttributeIndexForNodeId(id, name))
			if spec.hashOverrides[id] then spec.hashOverrides[id].poe2Guess = true end
			isChanged = true
		end
	end
	if isChanged then spec:BuildAllDependsAndPaths() end
	return isChanged
end

-- What the person has beyond what the app can add up. PoB forgets it when the settings are read again.
local function addBeyond(build, more)
	local list = build.configTab.modList
	for index = #list, 1, -1 do
		if list[index].source == FIT_SOURCE then table.remove(list, index) end
	end
	for _, attr in ipairs(FIT_ORDER) do
		if (more[attr] or 0) ~= 0 then list:NewMod(attr, "BASE", more[attr], FIT_SOURCE) end
	end
end

-- The most each attribute is asked, with the pieces of the other set of weapons too. And only by the pieces: a gem
-- of the build proves nothing of the person.
local function askedOf(build, others)
	local out, env = build.calcsTab.mainOutput, build.calcsTab.mainEnv
	local asked, byPieces = {}, {}
	for _, attr in ipairs(FIT_ORDER) do
		asked[attr], byPieces[attr] = numOrNil(out["Req" .. attr]) or 0, 0
		for _, one in ipairs(env.requirementsTableItems or {}) do
			byPieces[attr] = math.max(byPieces[attr], numOrNil(out[attr .. "RequirementsOn" .. tostring(one.sourceSlot)]) or 0)
		end
		-- What something else meets for a piece is not in the whole.
		byPieces[attr] = math.min(byPieces[attr], asked[attr])
	end
	if env.modDB:Flag(nil, "IgnoreAttributeRequirements") then return asked, byPieces end
	for _, raw in ipairs(others) do
		local isRead, item = pcall(function() return new("Item"):Item(raw) end)
		local need = isRead and item and item.base and item.requirements
		if need then
			local times = numOrNil(item.base.weapon and out.GlobalWeaponAttributeRequirements or out.GlobalItemAttributeRequirements) or 1
			for _, attr in ipairs(FIT_ORDER) do
				local by = math.floor((need[attr:lower() .. "Mod"] or 0) * times)
				asked[attr], byPieces[attr] = math.max(asked[attr], by), math.max(byPieces[attr], by)
			end
		end
	end
	return asked, byPieces
end

-- How many points go to each one: first what is asked, the smallest need first so that the most are met, and
-- what is left where there is the least to spare. `first`: what is asked before all the rest.
local function splitPoints(count, has, asked, each, first)
	local split = { Str = 0, Dex = 0, Int = 0 }
	for _, wants in ipairs(first and { first, asked } or { asked }) do
		local order = {}
		for _, attr in ipairs(FIT_ORDER) do
			order[#order + 1] = { attr = attr, need = math.max(0, math.ceil((wants[attr] - has[attr]) / each[attr] - 1e-6) - split[attr]) }
		end
		table.sort(order, function(a, b)
			if a.need ~= b.need then return a.need < b.need end
			return a.attr < b.attr
		end)
		for _, one in ipairs(order) do
			local give = math.min(count, one.need)
			split[one.attr], count = split[one.attr] + give, count - give
		end
	end
	local wanted = {}
	for _, attr in ipairs(FIT_ORDER) do
		if asked[attr] > 0 then wanted[#wanted + 1] = attr end
	end
	if #wanted == 0 then wanted = FIT_ORDER end
	for _ = 1, count do
		local least
		for _, attr in ipairs(wanted) do
			local spare = has[attr] + split[attr] * each[attr] - asked[attr]
			if not least or spare < least.spare then least = { attr = attr, spare = spare } end
		end
		split[least.attr] = split[least.attr] + 1
	end
	return split
end

-- `isWorn`: the pieces on are on the person, so what they ask is met whatever the app could add up. `beyond`: how much
-- the person's own numbers, read in the game, were over what the app adds up, with the points of `counted` in it.
local function fitAttributes(build, opts)
	local function frame()
		build.buildFlag = true
		nextFrame()
	end
	local counted = {}
	for _, id in ipairs(opts.counted or {}) do counted[id] = true end
	local arePiecesFirst = opts.isWorn or opts.arePiecesFirst
	state.fit = { others = opts.others, counted = opts.counted, arePiecesFirst = arePiecesFirst }
	local free = unsaidNodes(build, counted)
	local isBare = guessNodes(build, {}, {})
	if opts.isWorn or opts.beyond then addBeyond(build, {}) end
	if isBare or opts.isWorn or opts.beyond then frame() end
	local has, each, fixed = {}, {}, {}
	local out, modDB = build.calcsTab.mainOutput, build.calcsTab.mainEnv.modDB
	for _, attr in ipairs(FIT_ORDER) do
		local times = calcLib.mod(modDB, nil, attr)
		fixed[attr:lower()] = numOrNil(out[attr]) or 0
		has[attr] = fixed[attr:lower()] + (opts.beyond and opts.beyond[attr:lower()] or 0)
		each[attr] = math.max(0.01, 5 * times)
	end
	local asked, byPieces = askedOf(build, opts.others or {})
	local split = splitPoints(#free, has, asked, each, arePiecesFirst and byPieces or nil)
	local isMoved = guessNodes(build, free, split)
	local more, isMore = {}, false
	for _, attr in ipairs(FIT_ORDER) do
		local by = opts.beyond and opts.beyond[attr:lower()] or 0
		local short = opts.isWorn and math.max(0, byPieces[attr] - has[attr] - split[attr] * each[attr]) or 0
		more[attr] = (by + short) * 5 / each[attr]
		if short > 0 then more[attr] = math.ceil(more[attr]) end
		isMore = isMore or more[attr] ~= 0
	end
	if isMore then addBeyond(build, more) end
	if isMoved or isMore then frame() end
	-- What a gem goes on missing is no reason to place the points again at each swap.
	state.fit.missing = {}
	for _, attr in ipairs(FIT_ORDER) do
		local now = build.calcsTab.mainOutput
		state.fit.missing[attr] = arePiecesFirst and math.max(0, (numOrNil(now["Req" .. attr]) or 0) - (numOrNil(now[attr]) or 0)) or 0
	end
	return { free = #free, fixed = fixed }
end

-- What is short after the points nobody told of go where they are needed most.
local function shortAttributes(out)
	local build = state.build
	local short, spare, need, points = {}, {}, 0, 0
	for _, attr in ipairs(FIT_ORDER) do
		spare[attr] = (numOrNil(out[attr]) or 0) - (numOrNil(out["Req" .. attr]) or 0)
		short[attr] = math.max(0, -spare[attr])
		need = need + short[attr]
	end
	if need == 0 or not build then return short end
	local guessed = { Str = 0, Dex = 0, Int = 0 }
	for id, chosen in pairs(build.spec.hashOverrides) do
		if chosen.poe2Guess and build.spec.allocNodes[id] then
			for attr, name in pairs(FIT_NAMES) do
				if chosen.dn == name then guessed[attr] = guessed[attr] + 1 end
			end
		end
	end
	for _, attr in ipairs(FIT_ORDER) do
		points = points + math.min(guessed[attr], math.max(0, math.floor(spare[attr] / 5)))
	end
	local order = { "Str", "Dex", "Int" }
	table.sort(order, function(a, b)
		if short[a] ~= short[b] then return short[a] < short[b] end
		return a < b
	end)
	for _, attr in ipairs(order) do
		local give = math.min(points, math.ceil(short[attr] / 5))
		points, short[attr] = points - give, math.max(0, short[attr] - 5 * give)
	end
	return short
end
-- A swap asks for something else: the points nobody told of may be where it needs them. What the person has beyond
-- the sum stays as it is, so a new piece is only missing what no way of placing the points reaches.
local function fitAgain(build)
	local out, fit = build.calcsTab.mainOutput, state.fit or {}
	local isShort = false
	for _, attr in ipairs(FIT_ORDER) do
		isShort = isShort or (numOrNil(out["Req" .. attr]) or 0) - (numOrNil(out[attr]) or 0) > (fit.missing and fit.missing[attr] or 0)
	end
	if not isShort then return end
	for id, chosen in pairs(build.spec.hashOverrides) do
		if chosen.poe2Guess and build.spec.allocNodes[id] then
			local found = fitAttributes(build, fit)
			-- It was only a try: what the person is missing is still what it was.
			state.fit = fit
			return found
		end
	end
end

-- The most each one can be, moving the guessed points and leaving the other two with what they are asked.
local function mostOf(out)
	local build, guessed, all = state.build, { Str = 0, Dex = 0, Int = 0 }, 0
	for id, chosen in pairs(build and build.spec.hashOverrides or {}) do
		if chosen.poe2Guess and build.spec.allocNodes[id] then
			for attr, name in pairs(FIT_NAMES) do
				if chosen.dn == name then guessed[attr], all = guessed[attr] + 1, all + 1 end
			end
		end
	end
	local most = {}
	for _, attr in ipairs(FIT_ORDER) do
		local has, free = numOrNil(out[attr]), all
		for _, other in ipairs(FIT_ORDER) do
			if other ~= attr then
				local bare = (numOrNil(out[other]) or 0) - 5 * guessed[other]
				free = free - math.max(0, math.ceil(((numOrNil(out["Req" .. other]) or 0) - bare) / 5))
			end
		end
		most[attr:lower()] = has and math.max(has, has + 5 * (free - guessed[attr])) or nil
	end
	return most
end

attributeFit.again, attributeFit.most = fitAgain, mostOf
attributeFit.unsaid, attributeFit.apply, attributeFit.short = unsaidNodes, fitAttributes, shortAttributes
end

function api_select_phase(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		-- poe2: choosing a stage is not a simulation, so it is never undone and leaves none behind.
		if state.undoStack[1] then
			restoreSnapshot(build, state.undoStack[1])
			state.undoStack = {}
		end
		-- Nivel antes de ConfigSet para enemyLevel acompanhar a fase escolhida.
		if opts.level then
			build.characterLevel = opts.level
			build.characterLevelAutoMode = false
		end
		if opts.spec then build.treeTab:SetActiveSpec(opts.spec) end
		if opts.itemSet then build.itemsTab:SetActiveItemSet(opts.itemSet) end
		if build.itemsTab and build.itemsTab.activeItemSet then
			local targetWeaponSet = opts.weaponSet
			if targetWeaponSet ~= 1 and targetWeaponSet ~= 2 then
				targetWeaponSet = state.savedWeaponSets[build.itemsTab.activeItemSetId] or 1
			end
			if build.itemsTab.activeItemSet.weaponSet ~= targetWeaponSet then
				build.itemsTab.activeItemSet.weaponSet = targetWeaponSet
				if build.itemsTab.PopulateSlots then
					build.itemsTab:PopulateSlots()
				end
			end
		end
		if opts.skillSet then build.skillsTab:SetActiveSkillSet(opts.skillSet) end
		if opts.configSet then build.configTab:SetActiveConfigSet(opts.configSet) end
		followFile(build, opts.mainSocketGroup)
		if build.configTab and build.configTab.BuildModList then
			build.configTab:BuildModList()
		end
		build.buildFlag = true
		nextFrame()
		-- A skill that this stage grants is only there now.
		if followFile(build, opts.mainSocketGroup) then
			build.buildFlag = true
			nextFrame()
		end
		state.fit = nil
		if #attributeFit.unsaid(build, {}) > 0 then attributeFit.apply(build, {}) end
		return buildSnapshot(build)
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end


function api_swap_item(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local slotName = assert(opts.slot, "slot obrigatorio")
		local slotCtl = assert(build.itemsTab.slots[slotName], "slot inexistente: " .. tostring(slotName))
		return simulate(build, function()
			if opts.raw and opts.raw ~= "" then
				local item = new("Item"):Item(opts.raw)
				assert(item and item.base, "item invalido")
				build.itemsTab:AddItem(item, true)
				slotCtl:SetSelItemId(item.id)
			elseif opts.itemId ~= nil then
				slotCtl:SetSelItemId(opts.itemId)
			end
			build.itemsTab:PopulateSlots()
		end)
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- poe2: several pieces at once, with the numbers worked out once and not again after each. They go in one by one, as
-- `api_swap_item` puts them. A piece PoB does not read leaves its place as it was, and is told in `unread`.
function api_swap_items(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local items, unread = build.itemsTab, {}
		local function chosen()
			local ids = {}
			for name, slot in pairs(items.slots) do ids[#ids + 1] = name .. "=" .. (slot.selItemId or 0) end
			table.sort(ids)
			return table.concat(ids, ",")
		end
		local snapshot = simulate(build, function()
			for _, piece in ipairs((dkjson.decode(jsonPayload) or {}).items or {}) do
				local slotCtl = items.slots[piece.slot or ""]
				local isRead, item = pcall(function() return new("Item"):Item(piece.raw) end)
				if slotCtl and isRead and item and item.base then
					items:AddItem(item, true)
					slotCtl:SetSelItemId(item.id)
					items:PopulateSlots()
					-- The skills of the pieces join the list in the order the pieces came.
					if item.grantedSkills and item.grantedSkills[1] then
						build.buildFlag = true
						nextFrame()
					end
				else
					unread[#unread + 1] = tostring(piece.slot)
				end
			end
			build.buildFlag = true
			nextFrame()
			-- What fits in a hand depends on what the other pieces give, known only now.
			local before = chosen()
			items:PopulateSlots()
			build.buildFlag = chosen() ~= before
		end, true)
		snapshot.unread = unread
		return snapshot
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- poe2: once the person's own pieces are on. It stays until a stage is chosen again.
function api_fit_attributes(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local found = attributeFit.apply(build, dkjson.decode(jsonPayload) or {})
		local snapshot = buildSnapshot(build)
		snapshot.fit = found
		return snapshot
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

function api_leaf_nodes()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local spec = build.spec
		local candidates = {}
		for id, node in pairs(spec.allocNodes or {}) do
			if not node.isClassStart and not node.isAscendancyStart and node.type ~= "ClassStart" and node.type ~= "AscendClassStart" then
				local adj = 0
				for _, other in ipairs(node.linked or {}) do
					if spec.allocNodes[other.id] then adj = adj + 1 end
				end
				if adj == 1 and node.dn and node.dn ~= "" then
					candidates[#candidates + 1] = { id = id, name = node.dn, type = node.type or "", stats = node.sd or {} }
				end
			end
		end
		table.sort(candidates, function(a, b)
			if (a.type == "Notable") ~= (b.type == "Notable") then return a.type == "Notable" end
			return a.id < b.id
		end)
		return { ok = true, candidates = candidates }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

function api_swap_node(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local nodeId = assert(tonumber(opts.nodeId), "nodeId obrigatorio")
		local action = assert(opts.action, "action obrigatoria (dealloc|alloc)")
		local spec = build.spec
		local node = assert(spec.nodes[nodeId], "no inexistente: " .. tostring(nodeId))
		return simulate(build, function()
			if action == "dealloc" then
				spec:DeallocNode(node)
			elseif action == "alloc" then
				spec:AllocNode(node)
			else
				error("action invalida: " .. tostring(action))
			end
			spec:BuildAllDependsAndPaths()
		end)
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- With no simulation left, the numbers are already the stage's own.
function api_undo()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local snapshot = table.remove(state.undoStack)
		if snapshot then restoreSnapshot(build, snapshot) end
		return buildSnapshot(build)
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Valor de cada mod numa peca: metodo do TradeQueryGenerator do PoB (peca vazia da mesma base + um mod por vez),
-- mas com dano e resistencia separados e so com os mods que a base e o nivel aceitam.
local MOD_SCAN_BUDGET_MS = 2000
local TEST_ITEM_ID = -1
local MOD_ID_VARIANTS = { "fractured", "crafted", "desecrated" }
local modScanData = nil
local fillLostRanges

local function loadModScanData()
	if not modScanData then
		local ids = {}
		for _, cat in ipairs(require("Data.TradeSiteStats")) do
			for _, entry in ipairs(cat.entries) do ids[entry.id] = true end
		end
		modScanData = { ids = ids, query = LoadModule("Data/QueryMods.lua"), helpers = require("Classes.TradeHelpers") }
		fillLostRanges(modScanData.query.Explicit)
	end
	return modScanData
end

-- PoB 0.28.0 split "Shield" into four types. For the person they are still one kind of piece.
local function kindOf(item)
	return item and (item.base.tags.shield and "Shield" or item.type)
end

-- The four shields search as "Shield": PoB sends a targe to the focus category, and each type's own list has few mods.
local function tradeCategoryIn(scan, slotName, item)
	if kindOf(item) == "Shield" then return "armour.shield", "Shield" end
	return scan.helpers.getTradeCategory(slotName, item)
end

local function tradeIdVariants(id, known)
	local found = { id }
	for _, kind in ipairs(MOD_ID_VARIANTS) do
		local variant = id:gsub("^explicit%.", kind .. ".")
		if variant ~= id and known[variant] then found[#found + 1] = variant end
	end
	return found
end

-- Faixa de um tier na ordem dos "#" do texto do site; nil quando os numeros nao batem com o texto.
local function tierRange(lines, holes)
	local text, pos, lows, highs = table.concat(lines, " "), 1, 0, 0
	local count = 0
	while true do
		local s, e, low, high = text:find("%(?(%-?%d+%.?%d*)%-?(%d*%.?%d*)%)?", pos)
		if not s then break end
		low = tonumber(low)
		high = tonumber(high) or low
		lows, highs, count, pos = lows + low, highs + high, count + 1, e + 1
	end
	if count ~= holes or count == 0 then return nil end
	return lows / count, highs / count
end

local function modLineFor(entry, value)
	local special = entry.specialCaseData or {}
	local single = value == 1 or value == -1
	local line = (single and special.overrideModLineSingular) or (not single and special.overrideModLinePlural)
		or special.overrideModLine or entry.tradeMod.text
	if entry.invertOnNegative and value < 0 then
		line = line:gsub("([^ ]+) increased", "%1 \1"):gsub("([^ ]+) reduced", "%1 increased"):gsub("\1", "reduced")
		value = -value
	end
	if line:find("+#", 1, true) and value >= 0 then
		line = line:gsub("#", value)
	elseif entry.usePositiveSign and value >= 0 then
		line = line:gsub("#", "+" .. value)
	else
		line = line:gsub("%+?#", value)
	end
	return (line:gsub("%s*%(Local%)", ""))
end

local function modTemplate(line)
	return (line:gsub("%s*%(Local%)", ""):gsub("%+?%-?%d+%.?%d*", "#"):gsub("%+#", "#"))
end

local function wornRolls(item)
	local rolls = {}
	for _, modLine in ipairs(item.explicitModLines) do
		if item:CheckModLineVariant(modLine) then
			local line = modLine.range and itemLib.applyRange(modLine.line, modLine.range, modLine.valueScalar) or modLine.line
			local sum, count = 0, 0
			for n in line:gmatch("%d+%.?%d*") do sum, count = sum + tonumber(n), count + 1 end
			local key = modTemplate(line)
			if count > 0 then rolls[key] = (rolls[key] or 0) + sum / count end
		end
	end
	return rolls
end

-- Aneis e cintos feitos na arvore da brecha tem mods proprios, de um grupo ou do outro. Sem `tree`, so os que saem numa peca comum.
local BREACH_TREES = { minion = "genesis_tree_minion", caster = "genesis_tree_caster" }

local function rollsOn(item, mod, tree)
	for index, key in ipairs(mod.weightKey) do
		local fromTree = key == BREACH_TREES.minion or key == BREACH_TREES.caster
		if item.base.tags[key] and (not fromTree or key == BREACH_TREES[tree]) then return mod.weightVal[index] > 0 end
	end
	return false
end

-- poe2: PoB 0.28.0 split shields into four types and gave quarterstaves their own, and its list of mods to search lost all the
-- prefixes and suffixes of shields and most of the quarterstaves'. Rebuild what is missing from the mods these bases can
-- roll, as its generator does. Remove once upstream lists them.
function fillLostRanges(explicit)
	local lost = { Shield = {}, Quarterstaff = {} }
	for _, base in pairs(data.itemBases) do
		local category = base.tags.shield and "Shield" or base.type
		if lost[category] then table.insert(lost[category], { base = base }) end
	end
	for category, pieces in pairs(lost) do
		local rebuilt = {}
		for _, group in ipairs({ "Item", "Desecrated", "Bloodmarked" }) do
			for _, mod in pairs(data.itemMods[group]) do
				local rolls = false
				for _, piece in ipairs((mod.type == "Prefix" or mod.type == "Suffix") and mod.tradeHashes and pieces or {}) do
					rolls = rolls or rollsOn(piece, mod)
				end
				for hash, lines in pairs(rolls and mod.tradeHashes or {}) do
					local entry = explicit[tostring(hash)]
					if entry and (rebuilt[entry] or not entry[category]) then
						local _, holes = entry.tradeMod.text:gsub("#", "")
						local low, high = tierRange(lines, holes)
						if not low and holes > 0 then
							-- Another number in the text, as in "at least 10 Combo": the roll is the first one.
							low, high = table.concat(lines, " "):match("(%d+%.?%d*)%-?(%d*%.?%d*)")
							low = tonumber(low)
							high = tonumber(high) or low
						end
						low, high = low or 1, high or 1
						if entry.invertOnNegative and table.concat(lines, " "):find(" reduced ") then low, high = -high, -low end
						local range = entry[category] or { min = low, max = high }
						range.min, range.max = math.min(range.min, low), math.max(range.max, high)
						entry[category], rebuilt[entry] = range, true
					end
				end
			end
		end
	end
end

local function spawnableMods(item, category, level, scan)
	local found = {}
	for _, mod in pairs(data.itemMods.Item) do
		local common = rollsOn(item, mod)
		if (mod.type == "Prefix" or mod.type == "Suffix") and mod.tradeHashes
			and math.floor((mod.level or 1) * 0.8) <= level and (common or rollsOn(item, mod, "minion") or rollsOn(item, mod, "caster")) then
			for hash, lines in pairs(mod.tradeHashes) do
				local entry = scan.query.Explicit[tostring(hash)]
				local range = entry and entry[category]
				if range and scan.ids[entry.tradeMod.id] then
					local _, holes = entry.tradeMod.text:gsub("#", "")
					local low, high = range.min, range.max
					if holes > 0 and not entry.invertOnNegative then
						local tierLow, tierHigh = tierRange(lines, holes)
						if tierLow then low, high = tierLow, tierHigh end
					end
					local one = found[entry.tradeMod.id]
					if one and one.breach and common then one = nil end
					if one and not one.breach and not common then
						-- O que sai numa peca comum e medido so pelo que ela pode ter.
					elseif one then
						one.min, one.max = math.min(one.min, low), math.max(one.max, high)
						if one.affix ~= mod.type:lower() then one.affix = "both" end
					else
						found[entry.tradeMod.id] = { entry = entry, affix = mod.type:lower(), min = low, max = high, breach = not common }
					end
				end
			end
		end
	end
	local list = {}
	for id, one in pairs(found) do
		one.id = id
		list[#list + 1] = one
	end
	table.sort(list, function(a, b) return a.id < b.id end)
	return list
end

local function bareItem(worn)
	local bare = new("Item"):Item(worn:BuildRaw())
	assert(bare and bare.base, "item invalido")
	bare.rarity = "RARE"
	bare.title = bare.title or "Teste"
	bare.explicitModLines = {}
	-- So a skill da propria base fica; a que veio de um mod sai junto com a peca.
	local baseGrants = (bare.base.implicit or ""):match("Grants Skill: Level %b() ([^\n]+)")
	local kept = {}
	for _, modLine in ipairs(bare.implicitModLines) do
		if baseGrants and modLine.line:find("^Grants Skill") and modLine.line:find(baseGrants, 1, true) then
			kept[#kept + 1] = modLine
		end
	end
	bare.implicitModLines = kept
	if bare.corrupted then bare.enchantModLines = {} end
	bare:BuildAndParseRaw()
	return bare, kept[1] and bare.baseName or nil
end

-- O que a peca vale sem as runas: elas ficam na peca antiga, entao a nova so precisa igualar o resto.
local function withoutRunes(worn)
	local plain = new("Item"):Item(worn:BuildRaw())
	plain.runes = {}
	plain.runeModLines = {}
	plain:BuildAndParseRaw()
	return plain
end

local function runesIn(item)
	local count = 0
	for _, rune in pairs(item.runes or {}) do
		if rune and rune ~= "None" then count = count + 1 end
	end
	return count
end

local function gainOver(new, base)
	if not new or not base or base <= 0 or new ~= new or new == math.huge then return nil end
	return new / base - 1
end

-- Quanto a peca vazia deixa faltar do que a pessoa tem hoje: e o minimo que a nova precisa trazer.
local function shortfall(worn, bare)
	local keep = { resistances = {}, attributes = {} }
	for _, elem in ipairs({ "Fire", "Cold", "Lightning", "Chaos" }) do
		local now = numOrNil(worn[elem .. "Resist"])
		local total = numOrNil(bare[elem .. "ResistTotal"]) or numOrNil(bare[elem .. "Resist"])
		local counts = elem ~= "Chaos" or not worn.ChaosInoculation
		keep.resistances[elem:lower()] = counts and now and total and math.max(0, math.ceil(now - total)) or 0
	end
	for _, attr in ipairs({ "Str", "Dex", "Int" }) do
		local need = math.min(numOrNil(worn["Req" .. attr]) or 0, numOrNil(worn[attr]) or 0)
		keep.attributes[attr:lower()] = math.max(0, math.ceil(need - (numOrNil(bare[attr]) or 0)))
	end
	local free = math.min(0, numOrNil(worn.SpiritUnreserved) or 0)
	keep.spirit = math.max(0, math.ceil(free - (numOrNil(bare.SpiritUnreserved) or 0)))
	return keep
end

function api_mod_values(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local slotName = assert(opts.slot, "slot obrigatorio")
		local slotCtl = assert(build.itemsTab.slots[slotName], "slot inexistente: " .. tostring(slotName))
		local worn = build.itemsTab.items[slotCtl.selItemId]
		local scan = loadModScanData()
		local tradeCategory, category
		if worn and worn.base then
			tradeCategory, category = tradeCategoryIn(scan, slotName, worn)
		end
		if not category then return { ok = true, supported = false } end

		local startedAt = GetTime()
		local bare, grantingBase = bareItem(worn)
		local calc, wornOutput = build.calcsTab:GetMiscCalculator()
		-- Uma skill que so a peca de agora da (a aura de um cinto) nao vem na nova.
		local grantedGroups = {}
		for _, group in ipairs(build.skillsTab.socketGroupList) do
			if group.enabled and group.slot == slotName and group.sourceItem then
				grantedGroups[#grantedGroups + 1] = group
			end
		end
		local lostGroups = grantingBase and {} or grantedGroups
		-- A troca do proprio PoB (repItem) tira a mao secundaria quando a principal e um cetro. Aqui a peca entra
		-- no lugar so durante a conta, e o lugar volta ao que era mesmo se a conta falhar.
		local function outputWith(item)
			local wornId, items = slotCtl.selItemId, build.itemsTab.items
			items[TEST_ITEM_ID], slotCtl.selItemId = item, TEST_ITEM_ID
			for _, group in ipairs(lostGroups) do group.enabled = false end
			local done, output = pcall(calc)
			for _, group in ipairs(lostGroups) do group.enabled = true end
			items[TEST_ITEM_ID], slotCtl.selItemId = nil, wornId
			if not done then error(output, 0) end
			return output
		end
		local function damageOf(output) return output.HeraldExplosion and output.HeraldExplosion.both or data.powerStatList.GetFromOutput(output, { stat = "FullDPS" }, true) end
		local bareOutput = outputWith(bare)
		local bareDamage, bareEhp = damageOf(bareOutput), numOrNil(bareOutput.TotalEHP)
		-- Quanto do dano some se a nova peca for de outra base, sem a skill desta.
		local grantedDamage = 0
		if grantingBase and bareDamage > 0 then
			lostGroups = grantedGroups
			grantedDamage = 1 - damageOf(outputWith(bare)) / bareDamage
			lostGroups = {}
			bareOutput = outputWith(bare)
		end
		-- A calculadora reaproveita tabelas de saida: o que a peca vazia deixa faltar e lido antes dos mods.
		local keep = shortfall(wornOutput, bareOutput)
		local wornGain = {
			damage = gainOver(damageOf(wornOutput), bareDamage),
			toughness = gainOver(numOrNil(wornOutput.TotalEHP), bareEhp),
		}

		local mods, rolls = spawnableMods(bare, category, build.characterLevel or 1, scan), wornRolls(worn)
		local values, cursor = {}, math.max(1, math.floor(tonumber(opts.cursor) or 1))
		while mods[cursor] and (#values == 0 or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local one = mods[cursor]
			local entry = one.entry
			local value = math.ceil((one.min + one.max) / 2)
			if one.max < 1 and one.max > 0 then value = one.max end
			local roll = rolls[modTemplate(entry.tradeMod.text)]
			if roll and roll > value and not entry.invertOnNegative then value = roll end
			bare.explicitModLines = { { line = modLineFor(entry, value), custom = true } }
			bare:BuildAndParseRaw()
			local output = outputWith(bare)
			values[#values + 1] = {
				ids = tradeIdVariants(one.id, scan.ids),
				text = entry.tradeMod.text,
				affix = one.affix,
				breach = one.breach,
				value = value,
				worn = roll,
				damage = gainOver(damageOf(output), bareDamage),
				toughness = gainOver(numOrNil(output.TotalEHP), bareEhp),
			}
			cursor = cursor + 1
		end

		local plain = withoutRunes(worn)
		local armour, weapon = plain.armourData or {}, plain.weaponData and plain.weaponData[1] or {}
		local mainSkill = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
		return {
			ok = true,
			supported = true,
			category = tradeCategory,
			grantingBase = grantingBase,
			grantedDamage = numOrNil(grantedDamage),
			level = build.characterLevel or 1,
			measured = wornOutput.FullDPS ~= nil and "included-skills" or "main-skill",
			mainSkill = judgedSkill(wornOutput, mainSkill and mainSkill.activeEffect.grantedEffect.name or "") or "",
			keep = keep,
			wornGain = wornGain,
			properties = {
				armour = numOrNil(armour.Armour),
				evasion = numOrNil(armour.Evasion),
				energyShield = numOrNil(armour.EnergyShield),
				spirit = numOrNil(plain.spiritValue),
				damagePerSecond = numOrNil(weapon.TotalDPS),
				runes = runesIn(worn),
			},
			total = #mods,
			mods = values,
			nextCursor = mods[cursor] and cursor or nil,
			luaMemKB = math.floor(collectgarbage("count")),
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Quanto vale cada support numa skill: tira um, poe outro no lugar e calcula de novo, so com o que o jogo aceita.
local MOST_SUPPORTS = 5

-- O PoB aceita um support pela lista ampla de tipos da gem do lacaio. No jogo vale o ataque que o lacaio usa, e o
-- ataque generico dos monstros vem marcado como corpo a corpo e projetil ao mesmo tempo.
local function minionAttackTypes(minionSkill)
	local types = {}
	for name, value in pairs(minionSkill.skillTypes) do types[name] = value end
	local flags = minionSkill.activeEffect.grantedEffect.statSets[1].baseFlags or {}
	if flags.melee and not flags.projectile then
		types[SkillType.Projectile], types[SkillType.RangedAttack], types[SkillType.ProjectilesFromUser] = nil, nil, nil
	elseif flags.projectile and not flags.melee then
		types[SkillType.Melee], types[SkillType.Strike] = nil, nil
	end
	return types
end

local function supportFits(effect, skill)
	if not calcLib.canGrantedEffectSupportActiveSkill(effect, skill) then return false end
	local matches = calcLib.doesTypeExpressionMatch
	if not effect.requireSkillTypes[1] or matches(effect.requireSkillTypes, skill.skillTypes) then return true end
	local minionSkill = skill.minion and skill.minion.mainSkill
	if not minionSkill then return false end
	local types = minionAttackTypes(minionSkill)
	return matches(effect.requireSkillTypes, types)
		and not (effect.excludeSkillTypes[1] and matches(effect.excludeSkillTypes, types))
end

local function sameSupportKind(a, b)
	if a.id == b.id or a.plusVersionOf == b.id or b.plusVersionOf == a.id then return true end
	for _, family in ipairs(a.gemFamily or {}) do
		for _, other in ipairs(b.gemFamily or {}) do
			if family == other then return true end
		end
	end
	return false
end

local function effectOf(gem) return gem.gemData and gem.gemData.grantedEffect or gem.grantedEffect end

local function supportIndexes(group)
	local indexes = {}
	for index, gem in ipairs(group.gemList) do
		local effect = effectOf(gem)
		if effect and effect.support then indexes[#indexes + 1] = index end
	end
	return indexes
end

local function newSupport(build, gemId)
	local gemData = assert(data.gems[gemId], "gem inexistente: " .. tostring(gemId))
	local gem = {
		nameSpec = gemData.name, gemId = gemId, level = 1, quality = 0, count = 1,
		enabled = true, enableGlobal1 = true, enableGlobal2 = true,
	}
	build.skillsTab:ProcessSocketGroup({ gemList = { gem } })
	-- O PoB so preenche isto ao desenhar a tela, e sem isto nao conta o atributo que o support pede.
	gem.supportEffect = { grantedEffect = gemData.grantedEffect }
	return gem
end

-- O que a pessoa sente se piorar, alem do dano e da resistencia a golpes.
local MORE_IS_BETTER = {
	"TotalDPS", "TotalEHP", "Life", "EnergyShield", "Mana", "FireResist", "ColdResist", "LightningResist", "ChaosResist",
	"LifeRegenRecovery", "EnergyShieldRegenRecovery", "ManaRegenRecovery", "EnergyShieldRecharge", "BlockChance", "SpellBlockChance",
	"EffectiveMovementSpeedMod", "MovementSpeedWhileUsingSkill", "DurationMod", "AreaOfEffectMod", "ProjectileCount", "PierceCount",
	-- O arquivo pode trazer um lacaio de cada: o Spirit que parece sobrar segura os outros.
	"Spirit", "PresenceRadius", "StunThreshold", "AilmentThreshold", "CharmLimit",
}
-- MinionRevivalSpeed, no PoB, e o tempo ate o lacaio voltar.
local LESS_IS_BETTER = { "EnergyShieldRechargeDelay", "Cooldown", "MinionRevivalSpeed" }

local function watch(into, out, prefix)
	for _, name in ipairs(MORE_IS_BETTER) do into[prefix .. name] = numOrNil(out[name]) end
	for _, name in ipairs(LESS_IS_BETTER) do into[prefix .. name] = numOrNil(out[name]) and -out[name] or nil end
	-- poe2: whoever takes no chaos damage neither wins nor loses with this resistance.
	if out.ChaosInoculation then into[prefix .. "ChaosResist"] = nil end
end

-- Quanto cada numero pode cair sem a pessoa notar. Spirit nada: poucos pontos a menos ja desligam um lacaio.
local function slack(name, was)
	return name == "Spirit" and 1e-6 or math.max(0.01 * math.abs(was), 0.001)
end

-- Tudo o que piorou mais do que a folga.
local function worsened(new, old)
	local list = {}
	for name, was in pairs(old.watched) do
		-- poe2: gone because the change made the build immune, it is no loss.
		local isImmune = name == "ChaosResist" and new.watched[name] == nil
		if not isImmune and (new.watched[name] or 0) < was - slack(name, was) then list[#list + 1] = name end
	end
	table.sort(list)
	return list
end

-- Os numeros que uma troca pode mudar. Com skills somadas pela pessoa, o dano e o da soma.
local function readOutput(out)
	local minion = out.Minion
	local own, sum = minion or out, numOrNil(out.FullDPS)
	local short = attributeFit.short(out)
	local watched = {}
	watch(watched, out, "")
	if minion then watch(watched, minion, "Minion.") end
	-- poe2: the attack and the explosion are watched apart, whichever of them is shown: one may grow while the other falls.
	-- Also of a change that takes the Herald away, for it to be measured the same way.
	local herald = not minion and out.HeraldExplosion or nil
	local worn = state.build and state.build.calcsTab and state.build.calcsTab.mainOutput
	if herald or not minion and worn and worn.HeraldExplosion then
		watched.TotalDPS = herald and herald.attack or sum or numOrNil(own.CombinedDPS) or 0
		watched.HeraldExplosion = herald and numOrNil(herald.damagePerSecond) or 0
	end
	return {
		watched = watched,
		manaCost = numOrNil(out.ManaCost),
		damage = herald and herald.both or sum or numOrNil(own.CombinedDPS) or 0,
		-- So os golpes: sangramento, veneno e fogo de varios lacaios nao se somam no mesmo alvo.
		hits = herald and herald.both or sum or numOrNil(own.TotalDPS) or 0,
		minion = minion ~= nil,
		toughness = numOrNil(out.TotalEHP),
		minionToughness = minion and numOrNil(minion.TotalEHP) or nil,
		area = numOrNil(own.AreaOfEffectMod) or numOrNil(out.AreaOfEffectMod),
		speed = numOrNil(herald and herald.replaced.Speed or own.Speed),
		-- O que a build pede, mesmo o que nao cabe: `SpiritReserved` para no que a pessoa tem.
		spiritUsed = (numOrNil(out.Spirit) or 0) - (numOrNil(out.SpiritUnreserved) or 0),
		spirit = math.max(0, -(numOrNil(out.SpiritUnreserved) or 0)),
		str = short.Str,
		dex = short.Dex,
		int = short.Int,
		spare = {
			spirit = numOrNil(out.SpiritUnreserved) or 0,
			str = (numOrNil(out.Str) or 0) - (numOrNil(out.ReqStr) or 0),
			dex = (numOrNil(out.Dex) or 0) - (numOrNil(out.ReqDex) or 0),
			int = (numOrNil(out.Int) or 0) - (numOrNil(out.ReqInt) or 0),
		},
	}
end

-- Calcula com este grupo como skill principal, sem mexer nos numeros da tela.
local function measureGroup(build, groupIndex, override)
	tidyMemory()
	local calcs, was = build.calcsTab.calcs, build.mainSocketGroup
	build.mainSocketGroup = groupIndex
	wipeGlobalCache()
	local done, env = pcall(function()
		local made = calcs.initEnv(build, "CALCULATOR", override)
		calcs.perform(made)
		return made
	end)
	build.mainSocketGroup = was
	wipeGlobalCache()
	if not done then error(env, 0) end
	local skill, active = env.player.mainSkill, {}
	for _, effect in ipairs(skill and skill.effectList or {}) do active[effect.grantedEffect.id] = true end
	local minionSkill = skill and skill.minion and skill.minion.mainSkill
	local read = readOutput(env.player.output)
	read.skill, read.active = skill, active
	read.attack = minionSkill and minionSkill.activeEffect.grantedEffect.id or nil
	return read
end

-- O que as outras skills reservam: quem gasta mais Spirit poe menos lacaios. O PoB nao desliga a skill
-- principal, entao a conta e feita com outra no lugar dela.
local function spiritWithout(build, groupIndex)
	local groups = build.skillsTab.socketGroupList
	for index, other in ipairs(groups) do
		if index ~= groupIndex and other.enabled and other.gemList[1] then
			groups[groupIndex].enabled = false
			local done, read = pcall(measureGroup, build, index)
			groups[groupIndex].enabled = true
			if not done then error(read, 0) end
			return read.spiritUsed
		end
	end
	return 0
end

local function compared(new, old)
	local gain = {}
	for _, stat in ipairs({ "damage", "hits", "toughness", "minionToughness", "area", "speed", "manaCost" }) do
		gain[stat] = gainOver(new[stat], old[stat])
	end
	-- Parte da reserva que muda: na skill, sobre a dela; na arvore, sobre a de todas.
	local own = old.ownSpirit or old.spiritUsed
	gain.spiritUsed = own > 0 and (new.spiritUsed - old.spiritUsed) / own or nil
	-- A quem ja falta Spirit, gastar mais nao tira nada quando a falta diminui.
	if gain.spiritUsed and new.spirit < old.spirit then gain.spiritUsed = math.min(0, gain.spiritUsed) end
	return gain
end

-- O motor nao ve tudo: um support que depende de uma condicao da luta aparece sem efeito nenhum.
local function changesAnything(gain)
	for _, value in pairs(gain) do
		if math.abs(value) > 0.0005 then return true end
	end
	return false
end

local NEEDS = { "spirit", "str", "dex", "int" }

-- O que a pessoa nao tem para usar a troca.
local function lacks(new, old)
	local short = {}
	for _, need in ipairs(NEEDS) do
		if new[need] > old[need] then short[need] = math.ceil(new[need]) end
	end
	return next(short) and short or nil
end

-- O que ja falta hoje e a troca resolve, ou faz faltar menos.
local function mends(new, old)
	local mended = {}
	for _, need in ipairs(NEEDS) do
		local was, left = math.ceil(old[need]), math.ceil(new[need])
		if left < was then mended[need] = { was = was, left = left } end
	end
	return next(mended) and mended or nil
end

local function statIsRead(statSet, stat)
	local map = statSet.statMap and statSet.statMap[stat]
	return map ~= nil and map[1] ~= nil
end

-- O support tem alguma linha que o motor nao transforma em numero?
local function fullyRead(effect)
	for _, statSet in ipairs(effect.statSets or {}) do
		for _, stat in ipairs(statSet.constantStats or {}) do
			if not statIsRead(statSet, stat[1]) then return false end
		end
		for _, stat in ipairs(statSet.stats or {}) do
			if not statIsRead(statSet, stat) then return false end
		end
	end
	return true
end

local CONDITION_TAGS = { Condition = true, ActorCondition = true, MultiplierThreshold = true, StatThreshold = true }

local function waitsForCondition(mod, store, cfg)
	for _, tag in ipairs(mod) do
		if CONDITION_TAGS[tag.type] then
			local value = store:EvalMod(mod, cfg)
			return value == nil or value == 0 or value == false
		end
	end
	return false
end

-- Um bonus "se voce matou ha pouco" conta zero quando a condicao nao esta marcada: o valor dele e maior na luta.
local function supportWaits(effect, skill)
	local source = "Skill:" .. effect.id
	for _, list in ipairs({ skill.skillModList, skill.minion and skill.minion.modDB or nil }) do
		local lists = { list }
		for _, mods in pairs(list.mods or {}) do lists[#lists + 1] = mods end
		for _, mods in ipairs(lists) do
			for _, mod in ipairs(mods) do
				if type(mod) == "table" and mod.source == source and waitsForCondition(mod, list, skill.skillCfg) then return true end
			end
		end
	end
	return false
end

local function lineageLeft(build, effect, skipGroup, skipIndex)
	if not effect.isLineage then return true end
	local used = 0
	for _, group in ipairs(build.skillsTab.socketGroupList) do
		for index, gem in ipairs(group.enabled and group.gemList or {}) do
			local other = effectOf(gem)
			if other and other.id == effect.id and not (group == skipGroup and index == skipIndex) then used = used + 1 end
		end
	end
	return used < build.calcsTab.mainEnv.player.modDB:Sum("BASE", nil, "MaxLineageCount")
end

-- Vale a pena medir `effect` no lugar `index`? Um support por familia em cada skill.
local function supportAllowed(build, group, index, effect)
	for _, other in ipairs(supportIndexes(group)) do
		if other ~= index and sameSupportKind(effect, effectOf(group.gemList[other])) then return false end
	end
	return lineageLeft(build, effect, group, index)
end

-- O efeito mesmo da mudanca: quase todo support muda o custo de mana, e so isso nao diz o que ele faz na luta.
local treeMeter
local SKILL_OWN = {
	TotalDPS = true, DurationMod = true, AreaOfEffectMod = true, ProjectileCount = true, PierceCount = true,
	Cooldown = true, MovementSpeedWhileUsingSkill = true,
}

local function showsEffect(gain)
	local effect = {}
	for stat, value in pairs(gain) do
		if stat ~= "manaCost" and stat ~= "spiritUsed" then effect[stat] = value end
	end
	return changesAnything(effect)
end

local function groupAt(build, index)
	local group = assert(build.skillsTab.socketGroupList[tonumber(index) or 0], "skill inexistente: " .. tostring(index))
	assert(group.enabled, "skill desligada")
	return group
end

local function withGem(group, index, gem, measure)
	local was = group.gemList
	local list = {}
	for i, one in ipairs(was) do
		if i ~= index then list[#list + 1] = one elseif gem then list[#list + 1] = gem end
	end
	if gem and index > #was then list[#list + 1] = gem end
	group.gemList = list
	local done, result = pcall(measure)
	group.gemList = was
	if not done then error(result, 0) end
	return result
end

-- O support entrou de fato, o ataque medido e o mesmo e nenhum outro support parou de valer.
local function stillWorks(new, old, effect, replaced)
	if not new.active[effect.id] or new.attack ~= old.attack then return false end
	for id in pairs(old.active) do
		if not new.active[id] and not (replaced and replaced.id == id) then return false end
	end
	return true
end

local function candidateSupports(build, skill)
	local found, level = {}, build.characterLevel or 1
	for gemId, gemData in pairs(data.gems) do
		local effect = gemData.grantedEffect
		if effect.support and not (effect.hidden or effect.legacy or effect.fromItem or effect.fromTree)
			and (effect.levels[1] and effect.levels[1].levelRequirement or 1) <= level and supportFits(effect, skill) then
			found[#found + 1] = { gemId = gemId, name = gemData.name, effect = effect }
		end
	end
	table.sort(found, function(a, b) return a.gemId < b.gemId end)
	return found
end

function api_support_values(jsonPayload)
	-- poe2: in short parts, as in api_node_effects.
	local SUPPORT_BUDGET_MS = 90
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local groupIndex = tonumber(opts.group)
		local listed = build.skillsTab.socketGroupList[groupIndex or 0]
		if listed and not listed.enabled then return { ok = true, supported = false } end
		local group, startedAt = groupAt(build, groupIndex), GetTime()
		-- Maldicao, oferenda e aura nao tem dano proprio: com `whole`, vale o que mudam na build inteira.
		local whole = opts.whole and (treeMeter(build)) or nil
		local function read()
			local own = measureGroup(build, groupIndex)
			if whole then own.whole = whole(nil, nil, true) end
			return own
		end
		local function gainOf(new, old) return compared(new.whole or new, old.whole or old) end
		local function worseThan(new, old)
			local worse = worsened(new, old)
			if not whole then return worse end
			local all = worsened(new.whole, old.whole)
			for _, name in ipairs(worse) do
				if SKILL_OWN[name] and not isValueInArray(all, name) then all[#all + 1] = name end
			end
			return all
		end
		local now = read()
		if not now.skill or now.skill.socketGroup ~= group or now.skill.activeEffect.grantedEffect.cannotBeSupported then
			return { ok = true, supported = false }
		end

		now.ownSpirit = now.spiritUsed - spiritWithout(build, groupIndex)

		local indexes, worn, without = supportIndexes(group), {}, {}
		for _, index in ipairs(indexes) do
			local gem = group.gemList[index]
			without[index] = withGem(group, index, nil, read)
			without[index].ownSpirit = now.ownSpirit
			local gain = gainOf(now, without[index])
			local effect = effectOf(gem)
			worn[#worn + 1] = {
				index = index, gemId = gem.gemId, name = gem.nameSpec, gain = gain,
				seen = showsEffect(gain) and fullyRead(effect) and not supportWaits(effect, now.skill),
			}
		end

		local places = {}
		if #indexes < MOST_SUPPORTS then
			places[1] = #group.gemList + 1
			without[places[1]] = now
		end
		for _, index in ipairs(indexes) do places[#places + 1] = index end
		local candidates, values = candidateSupports(build, now.skill), {}
		local cursor, first = math.max(1, math.floor(tonumber(opts.cursor) or 1)), true
		while candidates[cursor] and (first or GetTime() - startedAt < SUPPORT_BUDGET_MS) do
			local one, swaps = candidates[cursor], {}
			local gem = newSupport(build, one.gemId)
			for _, index in ipairs(places) do
				local old = group.gemList[index]
				if not (old and old.gemId == one.gemId) and supportAllowed(build, group, index, one.effect) then
					local new = withGem(group, index, gem, read)
					-- Sem efeito no primeiro lugar, nao tem nos outros.
					if not swaps[1] and not changesAnything(gainOf(new, without[index])) then break end
					if stillWorks(new, now, one.effect, old and effectOf(old)) then
						swaps[#swaps + 1] = { index = index, gain = gainOf(new, now), worse = worseThan(new, now), lacks = lacks(new, now) }
					end
				end
			end
			if swaps[1] then
				values[#values + 1] = { gemId = one.gemId, name = one.name, lineage = one.effect.isLineage == true, fullyRead = fullyRead(one.effect), swaps = swaps }
			end
			cursor, first = cursor + 1, false
		end
		return {
			ok = true,
			supported = true,
			group = groupIndex,
			skill = now.skill.activeEffect.grantedEffect.name,
			minion = (now.whole or now).minion,
			worn = worn,
			freeIndex = #indexes < MOST_SUPPORTS and #group.gemList + 1 or nil,
			supports = values,
			nextCursor = candidates[cursor] and cursor or nil,
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

function api_swap_support(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local index = assert(tonumber(opts.index), "index obrigatorio")
		local group, groupIndex = skillsByPlace(build)[tonumber(opts.group) or 0], nil
		for at, one in ipairs(build.skillsTab.socketGroupList) do
			if one == group then groupIndex = at end
		end
		group = groupAt(build, groupIndex)
		local old = group.gemList[index]
		local gem = opts.gemId and newSupport(build, opts.gemId) or nil
		if old then
			assert(effectOf(old) and effectOf(old).support, "o lugar nao e de support")
		else
			assert(gem and index == #group.gemList + 1 and #supportIndexes(group) < MOST_SUPPORTS, "lugar inexistente")
		end
		if gem then
			local effect, now = effectOf(gem), measureGroup(build, groupIndex)
			assert(effect.support and supportFits(effect, now.skill) and supportAllowed(build, group, index, effect), "support incompativel")
			local new = withGem(group, index, gem, function() return measureGroup(build, groupIndex) end)
			assert(stillWorks(new, now, effect, old and effectOf(old)), "support incompativel")
		end
		return simulate(build, function()
			if gem then group.gemList[index] = gem else table.remove(group.gemList, index) end
			build.skillsTab:ProcessSocketGroup(group)
		end)
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Quanto vale cada ponto da arvore: o caminho inteiro ate um no novo, e o ramo inteiro que sai com um no de agora.
local NODE_REACH = 8
local QUEST_POINTS = 24

-- Um ponto da arvore mexe em todas as skills. Quem usa lacaios tem todos em campo ao mesmo tempo, entao vale a soma
-- deles; nos outros casos vale a skill principal, ou as que a pessoa incluiu no Full DPS. Com `idle` entram tambem os
-- lacaios que hoje nao causam dano: o Umbral Well para os esqueletos, e sair dele os traz de volta.
function treeMeter(build, idle)
	local calc, wornOutput = build.calcsTab:GetMiscCalculator()
	local measured, others, counted = wornOutput.FullDPS ~= nil and "included-skills" or "main-skill", {}, { build.mainSocketGroup }
	local function copies(group) return math.max(1, numOrNil(group.gemList[1] and group.gemList[1].count) or 1) end
	local mainCopies = 1
	if measured == "main-skill" and wornOutput.Minion then
		for index, group in ipairs(build.skillsTab.socketGroupList) do
			if index == build.mainSocketGroup then
				mainCopies = copies(group)
			elseif group.enabled and group.gemList[1] then
				local read = measureGroup(build, index)
				if read.minion and (idle or read.hits > 0) then others[#others + 1] = { index = index, copies = copies(group) } end
			end
		end
		measured = "all-minions"
		for _, other in ipairs(others) do counted[#counted + 1] = other.index end
	elseif measured == "included-skills" then
		counted = {}
		for index, group in ipairs(build.skillsTab.socketGroupList) do
			if group.enabled and group.includeInFullDPS then counted[#counted + 1] = index end
		end
	end
	return function(add, remove, gemsMoved)
		local override = (add or remove or gemsMoved) and { addNodes = add, removeNodes = remove } or nil
		tidyMemory()
		if gemsMoved then wipeGlobalCache() end
		local read = readOutput(override and calc(override) or wornOutput)
		if gemsMoved then wipeGlobalCache() end
		if measured ~= "all-minions" then return read end
		read.damage, read.hits = read.damage * mainCopies, read.hits * mainCopies
		for _, other in ipairs(others) do
			local one = measureGroup(build, other.index, override)
			read.damage, read.hits = read.damage + one.damage * other.copies, read.hits + one.hits * other.copies
			for name, value in pairs(one.watched) do
				if name:find("^Minion%.") then read.watched[other.index .. "." .. name] = value end
			end
		end
		return read
	end, measured, wornOutput, counted
end

local function nodeIds(nodes)
	local ids = {}
	for node in pairs(nodes) do ids[#ids + 1] = node.id end
	table.sort(ids)
	return ids
end

local function describeNode(node)
	return { id = node.id, name = node.dn, kind = node.type:lower(), stats = node.sd or {} }
end

local function nodeSet(list)
	local set, count = {}, 0
	for _, node in ipairs(list) do
		if not set[node] then set[node], count = true, count + 1 end
	end
	return set, count
end

-- Com um lacaio como skill principal, o PoB da como certo que a pessoa atacou e acertou ha pouco, porque o lacaio
-- faz isso. No jogo e ela quem precisa fazer, entao so vale se ela marcou isso na configuracao.
local OWN_ACTS = {
	HitRecently = true, HitSpellRecently = true, HitMeleeRecently = true, HitProjectileRecently = true,
	AttackedRecently = true, CastSpellRecently = true,
}

local function asksToAct(node, build)
	if not build.calcsTab.mainEnv.minion then return false end
	local said = table.concat(node.sd or {}, " "):lower()
	if not said:find("you've", 1, true) and not said:find("you have", 1, true) then return false end
	for _, mod in ipairs(node.modList or {}) do
		local inner = type(mod.value) == "table" and mod.value.mod or nil
		for _, tags in ipairs({ mod, inner }) do
			for _, tag in ipairs(tags) do
				for _, var in ipairs(tag.varList or { tag.var }) do
					if tag.type == "Condition" and OWN_ACTS[var] and not build.configTab.input["condition" .. var] then return true end
				end
			end
		end
	end
	return false
end

local function nodeIsRead(node, build)
	return not node.unknown and not node.extra and not asksToAct(node, build)
end

local function nodeWaits(node, player, minion)
	for _, mod in ipairs(node.modList or {}) do
		local inner = type(mod.value) == "table" and mod.value.mod or nil
		if waitsForCondition(mod, player) or (inner and minion and waitsForCondition(inner, minion)) then return true end
	end
	return false
end

-- poe2: PoB also counts as dependents the passives a node unlocks, taken or not, and one not taken cannot be given back.
-- Not local: a Lua file has room for no more of those.
function goesWith(node)
	local taken = {}
	for _, other in ipairs(node.depends or {}) do
		if other.alloc then taken[#taken + 1] = other end
	end
	return taken
end

-- So os ramos que a pessoa pode devolver sem perder uma joia ou um ponto de ascendencia.
local function removable(node)
	if not node.alloc or node.isQuestReward or node.ascendancyName or (node.allocMode or 0) ~= 0 then return false end
	if node.type ~= "Normal" and node.type ~= "Notable" and node.type ~= "Keystone" then return false end
	for _, other in ipairs(goesWith(node)) do
		if other.type == "Socket" or other.containJewelSocket or other.ascendancyName or (other.allocMode or 0) ~= 0 then return false end
	end
	return #goesWith(node) <= NODE_REACH
end

local function reachable(node)
	if node.alloc or node.isQuestReward or node.ascendancyName or not node.path or node.pathDist > NODE_REACH or node.isOnlyWeaponSet then return false end
	if node.type == "Normal" then return node.pathDist == 1 and not node.isAttribute end
	return node.type == "Notable" or node.type == "Keystone"
end

function api_node_values(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local startedAt, targets = GetTime(), {}
		for _, node in pairs(build.spec.nodes) do
			if reachable(node) or removable(node) then targets[#targets + 1] = node end
		end
		table.sort(targets, function(a, b) return a.id < b.id end)
		local measure, measured, wornOutput = treeMeter(build)
		local now = measure()
		local env = build.calcsTab.mainEnv
		local player, minion = env.player.modDB, env.minion and env.minion.modDB
		local adds, removes = {}, {}
		local cursor, first = math.max(1, math.floor(tonumber(opts.cursor) or 1)), true
		while targets[cursor] and (first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local node = targets[cursor]
			local set, points = nodeSet(node.alloc and goesWith(node) or node.path)
			local new = node.alloc and measure(nil, set) or measure(set, nil)
			local list, one = node.alloc and removes or adds, describeNode(node)
			one.points, one.nodes, one.gain = points, nodeIds(set), compared(new, now)
			one.worse, one.lacks = worsened(new, now), lacks(new, now)
			one.attributePoints, one.fullyRead = 0, true
			for other in pairs(set) do
				one.fullyRead = one.fullyRead and nodeIsRead(other, build)
				if other.isAttribute then one.attributePoints = one.attributePoints + 1 end
			end
			if node.alloc then
				-- So deste no: um ramo so pode sair se o motor ve o que cada ponto dele faz.
				local alone = points == 1 and one.gain or compared(measure(nil, { [node] = true }), now)
				one.seen = node.isAttribute == true or (showsEffect(alone) and nodeIsRead(node, build) and not nodeWaits(node, player, minion))
				list[#list + 1] = one
			elseif changesAnything(one.gain) then
				one.from = node.pathRoot and node.pathRoot.id or nil
				list[#list + 1] = one
			end
			cursor, first = cursor + 1, false
		end
		local level = build.characterLevel or 1
		return {
			ok = true,
			measured = measured,
			mainSkill = judgedSkill(wornOutput, env.player.mainSkill and env.player.mainSkill.activeEffect.grantedEffect.name or "") or "",
			minion = wornOutput.Minion ~= nil,
			-- O arquivo nao diz quantos pontos sobram; este e o maximo do nivel, com todas as missoes.
			pointsUsed = (build.spec:CountAllocNodes()),
			mostPoints = level - 1 + QUEST_POINTS + (numOrNil(wornOutput.ExtraPoints) or 0),
			adds = adds,
			removes = removes,
			nextCursor = targets[cursor] and cursor or nil,
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Tudo o que se segurava antes continua seguro, e o caminho novo comeca em algum lugar. Um ponto que vale para as
-- duas armas nao pode depender de um que so vale para uma.
-- Uma Timeless troca o efeito dos pontos pelo numero dela, e o PoB nao tem essa tabela.
local function changesTree(item)
	if not item or item.type ~= "Jewel" then return false end
	return item.base.subType == "Timeless" or item.jewelData ~= nil and item.jewelData.conqueredBy ~= nil
end

local function opensTree(item)
	local jewel = item and item.type == "Jewel" and item.jewelData
	if not jewel then return false end
	return jewel.intuitiveLeapLike == true or jewel.alternateClassStart ~= nil or next(jewel.fromNothingKeystones or {}) ~= nil
end

-- Os pontos que as joias deixam pegar sem caminho (`loose`), e de onde mais um caminho pode sair (`starts`).
local function jewelReach(build, pieces, add, remove)
	local spec, reach = build.spec, { loose = {}, starts = {}, near = {} }
	local function open(center, index)
		for id in pairs(center and center.nodesInRadius and center.nodesInRadius[index] or {}) do
			local node = spec.nodes[id]
			if node and node.type ~= "ClassStart" and node.type ~= "Socket" and not node.ascendancyName then reach.loose[node] = true end
		end
	end
	for id in pairs(build.itemsTab.sockets) do
		local socket = spec.nodes[id]
		local piece = pieces and pieces["Jewel " .. id]
		local isIn = socket and ((socket.alloc and not (remove and remove[socket])) or add and add[socket])
		local item = isIn and (piece and piece.item or build.itemsTab.items[build.itemsTab.slots["Jewel " .. id].selItemId])
		if item and opensTree(item) then
			if item.jewelData.intuitiveLeapLike then open(socket, item.jewelRadiusIndex) end
			for name in pairs(item.jewelData.fromNothingKeystones or {}) do open(spec.tree.keystoneMap[name], item.jewelRadiusIndex) end
			local start = item.jewelData.alternateClassStart and spec.nodes[spec.tree.classStartNodeNameMap[item.jewelData.alternateClassStart]]
			if start then reach.starts[start] = true end
		end
	end
	local queue = {}
	for start in pairs(reach.starts) do queue[#queue + 1] = { start, 0 } end
	local at = 1
	while queue[at] do
		local node, steps = queue[at][1], queue[at][2]
		for _, other in ipairs(steps < NODE_REACH and node.linked or {}) do
			if not reach.near[other] and not other.ascendancyName and other.type ~= "ClassStart" then
				reach.near[other] = true
				queue[#queue + 1] = { other, steps + 1 }
			end
		end
		at = at + 1
	end
	return reach
end

local function usable(node, reach)
	local loose = reach and reach.loose[node]
	return not node.alloc and (loose or reach and reach.near[node] or node.path and node.pathDist <= NODE_REACH) and not node.isQuestReward and not node.ascendancyName
		and (node.type == "Normal" or node.type == "Notable" or node.type == "Socket") and not node.isOnlyWeaponSet
		and not node.unlockConstraint and not node.isMultipleChoiceVariant and not node.isMultipleChoiceOption
		and (loose or #(node.intuitiveLeapLikesAffecting or {}) == 0)
end

-- Em `add`, um numero e o conjunto de armas a que o ponto novo fica preso. O que so vale para um conjunto nao segura nada
-- do outro, nem o que vale para os dois. Um ponto solto, por causa de uma joia, fica sozinho e nao segura ninguem.
local function heldNodes(spec, add, remove, reach)
	local both, held = {}, {}
	local function modeOf(node) return type(add[node]) == "number" and add[node] or node.allocMode or 0 end
	local function spread(from, mode)
		local reached, queue = {}, {}
		for node in pairs(from) do reached[node], queue[#queue + 1] = true, node end
		local at = 1
		while queue[at] do
			for _, other in ipairs(queue[at].linked or {}) do
				if not reached[other] and not other.ascendancyName and ((other.alloc and not remove[other]) or add[other]) and modeOf(other) == mode then
					reached[other] = true
					queue[#queue + 1] = other
				end
			end
			at = at + 1
		end
		return reached
	end
	for _, node in pairs(spec.allocNodes) do
		if node.type == "ClassStart" then both[node] = true end
	end
	for start in pairs(reach.starts) do both[start] = true end
	both = spread(both, 0)
	for mode = 0, 3 do
		for node in pairs(mode == 0 and both or spread(both, mode)) do held[node] = true end
	end
	for node in pairs(reach.loose) do
		if (node.alloc and not remove[node]) or add[node] then held[node] = true end
	end
	return held
end

local function treeHolds(build, add, remove, pieces)
	local spec = build.spec
	local before = heldNodes(spec, {}, {}, jewelReach(build))
	local after = heldNodes(spec, add, remove, jewelReach(build, pieces, add, remove))
	for node in pairs(before) do
		if not remove[node] and not after[node] then return false end
	end
	for node in pairs(add) do
		if not after[node] then return false end
	end
	return true
end

-- Mede trocas inteiras (sai um ramo, entra outro caminho) sem simular: nada muda na build.
function api_measure_node_swaps(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local measure = treeMeter(build)
		local now, results = measure(), {}
		local function pick(ids, allocated)
			local list = {}
			for _, id in ipairs(ids or {}) do
				local node = assert(build.spec.nodes[id], "no inexistente: " .. tostring(id))
				assert((node.alloc == true) == allocated, "no no estado errado: " .. tostring(id))
				list[#list + 1] = node
			end
			return (nodeSet(list))
		end
		for index, swap in ipairs(opts.swaps or {}) do
			assert(index <= 20, "trocas demais")
			local add, remove = pick(swap.add, false), pick(swap.remove, true)
			local holds = treeHolds(build, add, remove)
			local new = holds and measure(add, remove) or now
			results[index] = { holds = holds, gain = compared(new, now), worse = worsened(new, now), lacks = lacks(new, now) }
		end
		return { ok = true, results = results }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Um plano e a diferenca inteira para a build do arquivo: supports trocados, pontos que entram, que saem e o atributo
-- de cada ponto de atributo. Ele so vale enquanto e medido; a build nunca muda.
local ATTRIBUTES = { Strength = true, Dexterity = true, Intelligence = true }

local function withAttribute(node, attribute)
	assert(node.isAttribute and ATTRIBUTES[attribute], "atributo invalido")
	for _, option in ipairs(node.options or {}) do
		if option.dn == attribute then
			local copy = { dn = option.dn, sd = option.sd, mods = option.mods, modKey = option.modKey, modList = option.modList, allocMode = node.alloc and node.allocMode or 0 }
			return setmetatable(copy, { __index = node })
		end
	end
	error("atributo invalido")
end

-- Os nos que entram e saem, como o PoB os conhece (`real`) e como devem contar (`add`, com o atributo escolhido).
local function planNodes(build, plan)
	local nodes = { add = {}, remove = {}, real = {}, gone = {} }
	local chosen, mainOnly, mainSet = {}, {}, build.calcsTab.mainEnv.weaponSet
	for _, one in ipairs(plan.attributes or {}) do chosen[one.id] = one.attribute end
	for _, id in ipairs(plan.mainOnly or {}) do mainOnly[id] = true end
	local function pick(id, allocated)
		local node = assert(build.spec.nodes[id], "no inexistente: " .. tostring(id))
		assert((node.alloc == true) == allocated, "no no estado errado: " .. tostring(id))
		return node
	end
	for _, id in ipairs(plan.remove or {}) do
		local node = pick(id, true)
		nodes.remove[node], nodes.gone[node] = true, true
	end
	for _, id in ipairs(plan.add or {}) do
		local node = pick(id, false)
		local view = chosen[id] and withAttribute(node, chosen[id]) or node
		if mainOnly[id] then
			assert(node.type == "Normal" or node.type == "Notable", "no de conjunto invalido: " .. tostring(id))
			view = setmetatable({ allocMode = mainSet }, { __index = view })
		end
		nodes.real[node] = mainOnly[id] and mainSet or 0
		nodes.add[view] = true
		chosen[id] = nil
	end
	for id, attribute in pairs(chosen) do
		local node = pick(id, true)
		assert(not nodes.gone[node], "no no estado errado: " .. tostring(id))
		nodes.remove[node], nodes.add[withAttribute(node, attribute)] = true, true
	end
	return nodes
end

local function planGems(build, plan, made)
	local changes = {}
	for _, swap in ipairs(plan.supports or {}) do
		local groupIndex, index = assert(tonumber(swap.group), "group obrigatorio"), assert(tonumber(swap.index), "index obrigatorio")
		local change = changes[groupIndex]
		if not change then
			local group = groupAt(build, groupIndex)
			change = { group = group, was = group.gemList, gems = { unpack(group.gemList) }, fresh = {}, out = {} }
			changes[groupIndex] = change
		end
		local old = change.was[index]
		assert(old and effectOf(old) and effectOf(old).support or not old and swap.gemId and index <= #change.was + MOST_SUPPORTS, "o lugar nao e de support")
		if old then change.out[effectOf(old).id] = true end
		local gem = false
		if swap.gemId then
			local key = groupIndex .. ":" .. swap.gemId
			made[key] = made[key] or newSupport(build, swap.gemId)
			gem = made[key]
			change.fresh[gem] = true
		end
		change.gems[index] = gem
	end
	for _, change in pairs(changes) do
		local list, last = {}, 0
		for index in pairs(change.gems) do last = math.max(last, index) end
		for index = 1, last do
			if change.gems[index] then list[#list + 1] = change.gems[index] end
		end
		change.gems = list
	end
	return changes
end

local function withGems(changes, measure)
	for _, change in pairs(changes) do change.group.gemList = change.gems end
	local done, a, b, c = pcall(measure)
	for _, change in pairs(changes) do change.group.gemList = change.was end
	if not done then error(a, 0) end
	return a, b, c
end

-- O maior nivel que a pessoa ja pode usar. Os de cima do natural so vem de corrupcao ou de equipamento.
local function mostGemLevel(build, gem)
	local levels, most = gem.gemData.grantedEffect.levels, gem.level
	for level = 1, gem.gemData.naturalMaxLevel or 0 do
		if levels[level] and (levels[level].levelRequirement or 0) <= (build.characterLevel or 1) then most = math.max(most, level) end
	end
	return most
end

-- A gem da skill, quando a pessoa pode melhora-la: a de um item ou corrompida fica como esta.
local function ownGem(group)
	local gem = group.gemList[1]
	if not group.enabled or not gem or group.source or gem.corrupted or not gem.gemData or gem.gemData.grantedEffect.support then return nil end
	return gem
end

local GEM_FIELDS = { "level", "quality", "reqLevel", "reqStr", "reqDex", "reqInt" }
local MOST_QUALITY = 20

local function withGemLevels(build, plan, measure)
	local undo = {}
	local done, a, b = pcall(function()
		for _, one in ipairs(plan.gems or {}) do
			local group = groupAt(build, one.group)
			local gem = assert(ownGem(group), "gem que nao muda")
			local was = {}
			for _, name in ipairs(GEM_FIELDS) do was[name] = gem[name] end
			undo[#undo + 1] = { gem, was }
			gem.level, gem.quality = one.level or gem.level, one.quality or gem.quality
			assert(gem.level <= mostGemLevel(build, { level = was.level, gemData = gem.gemData }), "nivel que a pessoa nao pode usar")
			assert(gem.quality <= math.max(MOST_QUALITY, was.quality or 0), "qualidade invalida")
			build.skillsTab:ProcessSocketGroup({ gemList = { gem } })
		end
		return measure()
	end)
	for index = #undo, 1, -1 do
		for _, name in ipairs(GEM_FIELDS) do undo[index][1][name] = undo[index][2][name] end
	end
	if not done then error(a, 0) end
	return a, b
end

-- As gems de skill que a pessoa ainda pode subir de nivel ou de qualidade.
function api_gem_levels()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local gems = {}
		for index, group in ipairs(build.skillsTab.socketGroupList) do
			local gem = ownGem(group)
			if gem then
				gems[#gems + 1] = {
					group = index, name = gem.nameSpec, level = gem.level, quality = gem.quality or 0,
					mostLevel = mostGemLevel(build, gem), mostQuality = math.max(MOST_QUALITY, gem.quality or 0),
				}
			end
		end
		return { ok = true, gems = gems }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- O jogo aceita estes supports juntos? Um por familia, com lugar para todos, e cada um valendo de fato.
local function gemsFit(build, change, skill)
	if #supportIndexes(change.group) > MOST_SUPPORTS then return false end
	for index, gem in ipairs(change.group.gemList) do
		local effect = effectOf(gem)
		if change.fresh[gem] and not (effect.support and supportFits(effect, skill) and supportAllowed(build, change.group, index, effect)) then return false end
	end
	return true
end

local function gemsWork(change, new, old)
	if new.attack ~= old.attack then return false end
	for gem in pairs(change.fresh) do
		if not new.active[effectOf(gem).id] then return false end
	end
	for id in pairs(old.active) do
		if not new.active[id] and not change.out[id] then return false end
	end
	return true
end

-- Pecas do plano, alem das joias. Frasco e amuleto de encanto ficam de fora: o motor nao ve quando eles agem.
local PIECE_SLOTS = {
	"Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Ring 3", "Belt",
	"Weapon 1 Swap", "Weapon 2 Swap",
}
local MOD_LINES = { "enchantModLines", "runeModLines", "implicitModLines", "explicitModLines" }

-- Todos os lugares do plano: as pecas e cada encaixe de joia que a pessoa ja pegou na arvore, ou que o plano pega.
local function pieceSlots(build, coming)
	local slots, sockets = { unpack(PIECE_SLOTS) }, {}
	for id in pairs(build.itemsTab.sockets) do
		local node = build.spec.nodes[id]
		if node and (node.alloc and (node.allocMode or 0) == 0 or coming and coming[node]) then sockets[#sockets + 1] = id end
	end
	table.sort(sockets)
	for _, id in ipairs(sockets) do slots[#slots + 1] = "Jewel " .. id end
	return slots
end

-- Os encaixes que ainda faltam pegar, do mais perto ao mais longe, com os pontos do caminho; o encaixe e o ultimo.
local function closedSockets(build)
	local list = {}
	for id in pairs(build.itemsTab.sockets) do
		local node = build.spec.nodes[id]
		if node and usable(node) then
			local path = {}
			for _, step in ipairs(node.path) do if not step.alloc then table.insert(path, 1, step.id) end end
			list[#list + 1] = { slot = "Jewel " .. id, path = path }
		end
	end
	table.sort(list, function(a, b) return #a.path < #b.path or #a.path == #b.path and a.slot < b.slot end)
	return list
end

local HAND_ARMOUR = { Shield = true, Focus = true }

local function eachModLine(item, visit)
	for _, name in ipairs(MOD_LINES) do
		for _, modLine in ipairs(item[name] or {}) do
			if item:CheckModLineVariant(modLine) then visit(modLine) end
		end
	end
end

local function unreadLines(item)
	local lines = {}
	eachModLine(item, function(modLine)
		-- O PoB guarda como mod o requisito de atributo do texto do jogo.
		local requirement = modLine.line:find("^[SDI]%a+: %d+")
		if modLine.extra and not requirement and not modLine.line:find("^Grants Skill") then lines[#lines + 1] = modLine.line end
	end)
	return lines
end

local function pieceName(item)
	return item.title and (item.title .. ", " .. item.baseName) or item.name
end

-- Le o texto copiado do jogo ou do site. Nil quando o PoB nao conhece a base.
local function readPiece(raw)
	local done, item = pcall(function() return new("Item"):Item(raw) end)
	if not done or not item.base then return nil end
	return item
end

-- As runas que a pessoa pode por nesta peca. O PoB mostra tambem as presas ao encaixe, as que mudam a propria peca e as
-- de nivel maior que o dela.
local function runesFor(build, item)
	if not item.baseModList then item:BuildModList() end
	local list, known = {}, {}
	for _, rune in ipairs(build.itemsTab:GetValidRunesForItem(item)) do
		local plain = rune.name ~= "None" and not rune.isSocketBound and (rune.req or 0) <= (build.characterLevel or 1)
		for _, mod in pairs(data.itemMods.Runes[rune.name] or {}) do plain = plain and mod.canSocketInCorruptedSanctified end
		if plain then
			list[#list + 1] = rune
			known[rune.name] = true
		end
	end
	return list, known
end

local function runeLimit(name)
	for _, mod in pairs(data.itemMods.Runes[name] or {}) do
		if mod.limit then return mod.limitId or name, mod.limit end
	end
end

-- O PoB so avisa quando a build passa do limite de uma runa; o jogo nao deixa.
local function runeCounts(build, pieces)
	local counts = {}
	local function count(name)
		local key = name and runeLimit(name)
		if key then counts[key] = (counts[key] or 0) + 1 end
	end
	for _, slotName in ipairs(PIECE_SLOTS) do
		local slot = build.itemsTab.slots[slotName]
		local item = pieces[slotName] and pieces[slotName].item or slot and build.itemsTab.items[slot.selItemId]
		for _, piece in pairs(pieces) do if piece.frees == slotName then item = nil end end
		for index = 1, item and item.itemSocketCount or 0 do count(item.runes[index]) end
	end
	if build.calcsTab.mainEnv.modDB:Flag(nil, "SocketRunesOnCharacter") then
		for slotName in pairs(build.itemsTab.runeSlots) do count((build.itemsTab.activeItemSet[slotName] or {}).runeName) end
	end
	return counts
end

local function runesFit(build, pieces)
	local before
	for _, piece in pairs(pieces) do
		for _, name in ipairs(piece.item.runes) do
			local key, most = runeLimit(name)
			if key then
				before = before or { worn = runeCounts(build, {}), new = runeCounts(build, pieces) }
				if before.new[key] > most and before.new[key] > (before.worn[key] or 0) then return false end
			end
		end
	end
	return true
end

-- As vagas de runa vazias contam com as runas da peca de agora, que a pessoa teria de comprar de novo.
local function fillSockets(build, item, worn)
	local spare, bought = {}, {}
	if kindOf(worn) ~= kindOf(item) or (item.itemSocketCount or 0) == 0 then return bought end
	local _, allowed = runesFor(build, item)
	for _, rune in ipairs(worn.runes or {}) do
		if allowed[rune] then spare[#spare + 1] = rune end
	end
	for index = 1, item.itemSocketCount or 0 do
		if not item.runes[index] or item.runes[index] == "None" then
			item.runes[index] = spare[#bought + 1] or "None"
			if item.runes[index] ~= "None" then bought[#bought + 1] = item.runes[index] end
		end
	end
	if bought[1] then
		item:UpdateRunes()
		item:BuildAndParseRaw()
	end
	return bought
end

-- A passiva ungida no amuleto de agora tambem se refaz no novo, menos num corrompido.
local function anointed(item)
	for _, modLine in ipairs(item.enchantModLines or {}) do
		if modLine.line:find("^Allocates ") then return modLine.line end
	end
end

local function anointLikeWorn(item, worn)
	local line = worn and worn.type == "Amulet" and item.type == "Amulet" and anointed(worn)
	if not line or item.corrupted or anointed(item) then return nil end
	table.insert(item.enchantModLines, 1, { line = line, enchant = true })
	item:BuildAndParseRaw()
	return (line:gsub("^Allocates ", ""))
end

-- As skills que a peca de agora da, e o que acontece com cada uma quando a nova entra.
local function grantedBy(build, slotName, item, worn)
	local moves, news, fresh = {}, {}, {}
	for _, skill in ipairs(item and item.grantedSkills or {}) do fresh[skill.skillId] = skill end
	for index, group in ipairs(build.skillsTab.socketGroupList) do
		local gem = group.gemList[1]
		if group.slot == slotName and gem and (group.sourceItem or group.source == "Default Attack") then
			local same = group.sourceItem and fresh[gem.skillId]
			local kept = same or (group.source == "Default Attack" and kindOf(worn) == kindOf(item))
			moves[#moves + 1] = { index = index, group = group, gem = gem, kept = kept and true or false, level = same and same.level or nil }
			if same then fresh[gem.skillId] = nil end
		end
	end
	for id in pairs(fresh) do news[#news + 1] = data.skills[id] and data.skills[id].name or id end
	table.sort(news)
	return moves, news
end

local function slotInUse(build, slotName, coming)
	local slot = build.itemsTab.slots[slotName]
	if not slot or not isValueInArray(pieceSlots(build, coming), slotName) then return false end
	if slotName == "Ring 3" and not build.calcsTab.mainEnv.modDB:Flag(nil, "AdditionalRingSlot") then return false end
	return not slot.weaponSet or slot.weaponSet == build.calcsTab.mainEnv.weaponSet
end

-- Ligado so durante o veredito de um item: medir tambem o que a pessoa ainda nao tem nivel para usar.
local aheadOfLevel = false

-- poe2: another kind of weapon, or a piece that takes the place of one. Only in the verdict on one item: a plan never
-- changes what the build fights with, nor empties a hand by itself.
local twoHands, withPieces = {}

-- Goes in the second hand and is no weapon.
function twoHands.isBeside(item) return HAND_ARMOUR[kindOf(item)] or item.type == "Quiver" or false end

-- Nil when nothing changes but the piece itself. `slot` and `item`: what has to leave the other hand, if anything does.
-- `emptyHand`: nothing is left in that one. `second`: the copied piece goes beside a weapon that is not the one in use.
function twoHands.of(build, slotName, item, worn)
	if not aheadOfLevel or not slotName:find("^Weapon") or kindOf(worn) == kindOf(item) then return nil end
	local tab, second = build.itemsTab, slotName:find("^Weapon 2") ~= nil
	local other = second and slotName:gsub("2", "1", 1) or slotName:gsub("1", "2", 1)
	local held = tab.items[tab.slots[other].selItemId]
	local goes = tab:IsItemValidForSlot(item, slotName)
	if goes and second and twoHands.isBeside(item) and (not worn or HAND_ARMOUR[kindOf(worn)]) then return nil end
	if not goes and not (second and twoHands.isBeside(item)) then return nil end
	-- With one like it in the other weapon set, that is where it goes.
	local spare = tab.items[tab.slots[slotName:find("Swap") and slotName:gsub(" Swap", "") or slotName .. " Swap"].selItemId]
	if spare and (spare.type == item.type or HAND_ARMOUR[kindOf(spare)] and HAND_ARMOUR[kindOf(item)]) then return nil end
	if not goes then return { slot = held and other, item = held, emptyHand = true, second = true } end
	if second then return {} end
	-- What is in the other hand may not go beside the new one; some passives let more of them.
	local leaves = false
	if held then
		tab.items[item.id] = item
		leaves = not tab:IsItemValidForSlot(held, other, setmetatable({ [slotName] = { selItemId = item.id } }, { __index = tab.activeItemSet }))
		tab.items[item.id] = nil
	end
	local wide = worn and worn.base.tags.twohand and not held
	return { slot = leaves and other or nil, item = leaves and held or nil, emptyHand = item.base.tags.onehand and (leaves or wide) and true or nil }
end

-- Whether every skill the damage counts could be used with some weapon that leaves room for this piece.
function twoHands.hasMate(build, item, counted)
	for _, index in ipairs(counted) do
		local gem = build.skillsTab.socketGroupList[index].gemList[1]
		local types, found = gem and effectOf(gem).weaponTypes, false
		for name in pairs(types or {}) do
			local info = data.weaponTypeInfo[name]
			if item.type == "Quiver" then
				found = found or name == "Bow"
			else
				found = found or info and info.oneHand and name ~= "None" or false
			end
		end
		if types and not found then return false end
	end
	return true
end

-- The skills that stop working with it. True when the numbers of the build are of one of them.
function twoHands.stops(build, slotName, piece, counted)
	local function working()
		local skill, on = measureGroup(build, build.mainSocketGroup).skill, {}
		for _, active in ipairs(skill and skill.actor.activeSkillList or {}) do
			if active.socketGroup and not active.activeEffect.statSet.skillFlags.disable then on[active.socketGroup] = true end
		end
		return on
	end
	local before, after, left = working(), withPieces(build, { [slotName] = piece }, working), {}
	for _, move in ipairs(piece.moves) do left[move.group] = true end
	for index, group in ipairs(build.skillsTab.socketGroupList) do
		if before[group] and not after[group] and not left[group] then
			if isValueInArray(counted, index) then return true end
			-- Hitting without a skill is of each weapon.
			if group.source ~= "Default Attack" then piece.stopped[#piece.stopped + 1] = effectOf(group.gemList[1]).name end
		end
	end
	return false
end

-- Por que esta peca nao serve neste lugar, que ja esta em uso, ou nil.
local function pieceRefused(build, slotName, item, worn, moves, counted, both)
	if not (both and both.second) and not build.itemsTab:IsItemValidForSlot(item, slotName) then return "wrong-slot" end
	if changesTree(item) or changesTree(worn) then return "changes-tree" end
	-- Outro tipo de arma muda as skills que funcionam: isso e outra build, nao uma troca de peca.
	if slotName:find("^Weapon") and kindOf(worn) ~= kindOf(item) and not both
		and not (slotName:find("^Weapon 2") and twoHands.isBeside(item) and (not worn or HAND_ARMOUR[kindOf(worn)])) then
		return "other-weapon"
	end
	if not aheadOfLevel and (item.requirements.level or 0) > (build.characterLevel or 1) then return "level" end
	for _, move in ipairs(moves) do
		if not move.kept and isValueInArray(counted, move.index) then return "loses-skill" end
	end
	return nil
end

-- As vagas em que a pessoa pode trocar a runa.
local function openSockets(build, item)
	local open, valid = {}, build.itemsTab:GetValidRunesForItem(item)
	for index = 1, item.itemSocketCount or 0 do
		open[index] = not build.itemsTab:IsSocketBoundRune(item, item.runes[index], valid)
	end
	return open
end

local function canAnoint(item)
	return (item.canBeAnointed or item.base.type == "Amulet") and not item.corrupted and not item.sanctified and not item.mirrored
end

local function anointWith(item, name)
	for index, modLine in ipairs(item.enchantModLines) do
		if modLine.line:find("^Allocates ") then
			table.remove(item.enchantModLines, index)
			break
		end
	end
	if name ~= "" then table.insert(item.enchantModLines, 1, { line = "Allocates " .. name, enchant = true }) end
	item:BuildAndParseRaw()
end

-- Troca as runas e a uncao de uma peca. Falso quando o jogo nao deixa.
local function craftPiece(build, item, craft)
	local runes = craft.runes or {}
	if next(runes) then
		local _, allowed = runesFor(build, item)
		local open = openSockets(build, item)
		for index, name in pairs(runes) do
			if not open[index] or name ~= "None" and not allowed[name] then return false end
		end
		for index = 1, item.itemSocketCount do item.runes[index] = runes[index] or item.runes[index] or "None" end
		item:UpdateRunes()
		item:BuildAndParseRaw()
	end
	if craft.anoint then
		if not canAnoint(item) then return false end
		anointWith(item, craft.anoint)
	end
	return true
end

local function craftKey(craft)
	local parts = {}
	for index, name in pairs(craft and craft.runes or {}) do parts[#parts + 1] = index .. "=" .. name end
	table.sort(parts)
	return table.concat(parts, "|") .. "#" .. tostring(craft and craft.anoint)
end

-- Uma peca pronta para entrar num lugar. Cada uma e montada uma vez por pedido. Sem texto, e a de agora.
local function pieceFor(build, slotName, raw, counted, made, craft)
	local key = slotName .. "\n" .. (raw or "") .. "\n" .. craftKey(craft)
	if made[key] then return made[key] end
	local slot = build.itemsTab.slots[slotName]
	local worn = slot and build.itemsTab.items[slot.selItemId]
	local item = readPiece(raw or assert(worn, "lugar vazio"):BuildRaw())
	if not item then
		made[key] = { refused = "not-recognised" }
		return made[key]
	end
	local piece = { item = item, worn = worn, runes = raw and fillSockets(build, item, worn) or {}, anoint = raw and anointLikeWorn(item, worn) or nil }
	if craft and not craftPiece(build, item, craft) then
		made[key] = { refused = "craft" }
		return made[key]
	end
	-- O PoB conta como feito o que so o lacaio faz: essas linhas nao valem na conta. As da peca de agora ja contavam.
	eachModLine(item, function(modLine)
		if (raw or modLine.rune) and not modLine.extra and asksToAct({ sd = { modLine.line }, modList = modLine.modList }, build) then modLine.extra = modLine.line end
	end)
	made.count = (made.count or 0) + 1
	item.id = TEST_ITEM_ID - made.count
	item:BuildModList()
	piece.moves, piece.news = grantedBy(build, slotName, item, worn)
	local both = twoHands.of(build, slotName, item, worn)
	if both and both.slot then
		piece.frees, piece.outToo = both.slot, both.item
		for _, move in ipairs((grantedBy(build, both.slot, nil, both.item))) do piece.moves[#piece.moves + 1] = move end
	end
	piece.stopped = {}
	piece.refused = pieceRefused(build, slotName, item, worn, piece.moves, counted, both)
	if piece.outToo and changesTree(piece.outToo) then piece.refused = "changes-tree" end
	if both then
		piece.emptyHand = both.emptyHand
		-- A quiver does nothing without its bow.
		if not piece.refused and (both.second and item.type == "Quiver" or twoHands.stops(build, slotName, piece, counted)) then
			piece.refused = both.second and twoHands.hasMate(build, item, counted) and "needs-main" or "other-weapon"
		end
	end
	made[key] = piece
	return piece
end

-- As pecas so ficam no lugar durante a conta, e tudo volta mesmo se ela falhar.
function withPieces(build, pieces, measure)
	local items, undo = build.itemsTab.items, {}
	local function put(tbl, key, value)
		undo[#undo + 1] = { tbl, key, tbl[key] }
		tbl[key] = value
	end
	local done, a, b = pcall(function()
		for slotName, piece in pairs(pieces) do
			put(items, piece.item.id, piece.item)
			put(build.itemsTab.slots[slotName], "selItemId", piece.item.id)
			if piece.frees then put(build.itemsTab.slots[piece.frees], "selItemId", 0) end
			for _, move in ipairs(piece.moves) do
				if not move.kept then
					put(move.group, "enabled", false)
				elseif move.level then
					put(move.group, "sourceItem", piece.item)
					put(move.gem, "level", move.level)
					put(move.gem, "sourceLevel", move.level)
				end
			end
		end
		return measure()
	end)
	for index = #undo, 1, -1 do undo[index][1][undo[index][2]] = undo[index][3] end
	if not done then error(a, 0) end
	return a, b
end

local function jewelLimit(item)
	if item.type == "Jewel" and item.limit then return { name = item.title or item.name, most = item.limit } end
end

-- Joias unicas tem um limite de quantas podem estar na arvore; o PoB so deixa de contar a que passa dele.
local function jewelsFit(build, pieces, coming)
	local counts = {}
	for _, slotName in ipairs(pieceSlots(build, coming)) do
		local slot = build.itemsTab.slots[slotName]
		local item = pieces[slotName] and pieces[slotName].item or slot and build.itemsTab.items[slot.selItemId]
		local limit = item and jewelLimit(item)
		if limit then
			counts[limit.name] = (counts[limit.name] or 0) + 1
			if counts[limit.name] > limit.most and pieces[slotName] then return false end
		end
	end
	return true
end

-- Nil quando o jogo nao aceita alguma delas.
local function planPieces(build, plan, counted, made)
	local pieces, raws, crafts, coming = {}, {}, {}, {}
	for _, id in ipairs(plan.add or {}) do coming[build.spec.nodes[id] or id] = true end
	for _, one in ipairs(plan.items or {}) do
		local slotName, raw = assert(one.slot, "slot obrigatorio"), assert(one.raw, "peca obrigatoria")
		assert(not raws[slotName], "duas pecas no mesmo lugar")
		raws[slotName] = raw
	end
	local function craftOf(slotName)
		crafts[slotName] = crafts[slotName] or { runes = {} }
		return crafts[slotName]
	end
	for _, one in ipairs(plan.runes or {}) do
		craftOf(assert(one.slot, "slot obrigatorio")).runes[assert(tonumber(one.socket), "vaga obrigatoria")] = assert(one.rune, "runa obrigatoria")
	end
	if plan.anoint then craftOf("Amulet").anoint = plan.anoint end
	for _, list in ipairs({ raws, crafts }) do
		for slotName in pairs(list) do
			if not pieces[slotName] then
				if not slotInUse(build, slotName, coming) then return nil end
				local piece = pieceFor(build, slotName, raws[slotName], counted, made, crafts[slotName])
				if piece.refused then return nil end
				pieces[slotName] = piece
			end
		end
	end
	for _, piece in pairs(pieces) do if piece.frees and pieces[piece.frees] then return nil end end
	return runesFit(build, pieces) and (next(pieces) == nil or jewelsFit(build, pieces, coming)) and pieces or nil
end

-- As skills cujo dano a arvore mede: so nelas trocar um support aparece no resultado.
local function planMeter(build)
	local measure, measured, wornOutput, counted = treeMeter(build)
	local meter = { measure = measure, measured = measured, counted = counted, worn = measure(), wornOutput = wornOutput, groups = {} }
	-- De que skill e o dano. Sem nome quando ele soma varias.
	local main = build.calcsTab.mainEnv.player.mainSkill
	if measured ~= "all-minions" and (measured == "main-skill" or wornOutput.HeraldExplosion) and main then
		meter.skill = judgedSkill(wornOutput, main.activeEffect.grantedEffect.name)
	end
	local made, madePieces = {}, {}
	function meter.pieces(plan) return planPieces(build, plan, counted, madePieces) end
	function meter.wornGroup(index)
		if not meter.groups[index] then
			local worn = measureGroup(build, index)
			worn.ownSpirit = worn.spiritUsed - spiritWithout(build, index)
			meter.groups[index] = worn
		end
		return meter.groups[index]
	end
	-- Sem `only`, a build inteira; com ele, so aquela skill, que e muito mais rapido. `also` sao skills a medir mesmo sem troca nelas.
	function meter.read(plan, only, also)
		if plan.gems and plan.gems[1] then
			local rest = {}
			for name, value in pairs(plan) do rest[name] = name ~= "gems" and value or nil end
			rest.levelled = true
			for _, one in ipairs(plan.gems) do meter.wornGroup(one.group) end
			return withGemLevels(build, plan, function() return meter.read(rest, only, also) end)
		end
		local nodes, changes, pieces = planNodes(build, plan), planGems(build, plan, made), meter.pieces(plan)
		if not pieces or not treeHolds(build, nodes.real, nodes.gone, pieces) then return nil end
		for index in pairs(changes) do meter.wornGroup(index) end
		for index in pairs(also or {}) do meter.wornGroup(index) end
		return withPieces(build, pieces, function() return withGems(changes, function()
			for index, change in pairs(changes) do
				if not gemsFit(build, change, meter.groups[index].skill) then return nil end
			end
			local override, parts = { addNodes = nodes.add, removeNodes = nodes.remove }, {}
			for index, change in pairs(changes) do
				if not only or index == only then
					parts[index] = measureGroup(build, index, override)
					if not gemsWork(change, parts[index], meter.groups[index]) then return nil end
				end
			end
			if only then return parts[only] or measureGroup(build, only, override), {} end
			for index in pairs(also or {}) do
				parts[index] = parts[index] or measureGroup(build, index, override)
			end
			return measure(nodes.add, nodes.remove, plan.levelled or next(changes) ~= nil or next(pieces) ~= nil), parts
		end) end)
	end
	-- Contra o arquivo ou, com `from`, contra outro plano ja lido.
	function meter.compare(new, parts, only, from, fromParts)
		local old = from or only and meter.wornGroup(only) or meter.worn
		local worse = worsened(new, old)
		local seen, short = {}, {}
		for _, name in ipairs(worse) do
			local was = old.watched[name]
			short["=" .. name] = was - slack(name, was) - (new.watched[name] or 0)
		end
		local spirit = new.spiritUsed - 1.01 * old.spiritUsed
		local spiritMended = new.spirit < old.spirit
		if spirit > 0 and not spiritMended then short.spiritLeft = spirit end
		for _, name in ipairs(worse) do seen[name] = true end
		for index, part in pairs(parts) do
			-- O arquivo pode trazer um lacaio de cada: o que um a mais custa conta sobre a skill dele.
			local was = fromParts and fromParts[index] or meter.groups[index]
			if part.spirit >= was.spirit and part.spiritUsed - was.spiritUsed > 0.01 * meter.groups[index].ownSpirit then worse[#worse + 1] = index .. ".SpiritReserved" end
			for _, name in ipairs(worsened(part, was)) do
				local own = index .. "." .. name
				if (SKILL_OWN[name] or name:find("^Minion%.")) and not seen[own] and index ~= build.mainSocketGroup then worse[#worse + 1] = own end
			end
		end
		table.sort(worse)
		return { holds = true, gain = compared(new, old), worse = worse, short = short, lacks = lacks(new, old), mends = mends(new, old) }
	end
	return meter
end

-- O outro conjunto de armas, quando a build ja usa nele uma arma deste tipo, e a skill mais forte que so funciona com ele.
local function otherSetFor(build, item)
	local mainSet, fits, both = build.calcsTab.mainEnv.weaponSet, false, false
	local set = mainSet == 1 and 2 or 1
	for _, slotName in ipairs(PIECE_SLOTS) do
		local slot = build.itemsTab.slots[slotName]
		local worn = slot and slot.weaponSet == set and build.itemsTab.items[slot.selItemId]
		fits = fits or worn and (worn.type == item.type or HAND_ARMOUR[worn.type] and HAND_ARMOUR[item.type]) or false
		-- poe2: one of another kind may serve there too, when a skill of that set can say how it does.
		both = both or worn and (item.base.tags.onehand or item.base.tags.twohand or twoHands.isBeside(item)) or false
	end
	if not fits and not both then return nil end
	local best, most = nil, 0
	for index, group in ipairs(build.skillsTab.socketGroupList) do
		local gem = group.gemList[1]
		if group.enabled and gem and group.source ~= "Default Attack" and group["set" .. set] ~= false and group["set" .. mainSet] == false then
			local read = measureGroup(build, index)
			if read.damage > most then best, most = { group = index, skill = gem.nameSpec or effectOf(gem).name }, read.damage end
		end
	end
	return best or fits and {} or nil
end

-- Responde o mesmo pedido como se a pessoa estivesse com o outro conjunto de armas, pela skill dada. Nada fica mudado.
local function inOtherSet(jsonPayload, answer)
	if not jsonPayload:find('"otherSet"', 1, true) then return nil end
	local opts, build = dkjson.decode(jsonPayload) or {}, state.build
	local group = tonumber(opts.otherSet)
	if not build or not group then return nil end
	opts.otherSet = nil
	local set, groups, included = build.itemsTab.activeItemSet, build.skillsTab.socketGroupList, {}
	local wasSet, wasMain = set.weaponSet, build.mainSocketGroup
	local function remade()
		wipeGlobalCache()
		build.calcsTab:BuildOutput()
	end
	set.weaponSet, build.mainSocketGroup = build.calcsTab.mainEnv.weaponSet == 1 and 2 or 1, group
	for index, one in ipairs(groups) do included[index], one.includeInFullDPS = one.includeInFullDPS, false end
	local done, res = pcall(function()
		remade()
		return answer(dkjson.encode(opts))
	end)
	set.weaponSet, build.mainSocketGroup = wasSet, wasMain
	for index, one in ipairs(groups) do one.includeInFullDPS = included[index] end
	remade()
	return done and res or toJson({ ok = false, error = tostring(res) })
end

-- poe2: PoB leaves the set asked for when the main skill does not work with it. Only for this answer, the strongest
-- skill that works there goes in its place; without any, the answer says which set it is of. The attack a weapon
-- brings by itself, or the punch, only holds the place, for the other numbers: nobody chose it, so its damage is not told.
local function snapshotWith(build, set)
	-- A guide lists as a gem the skill of an item or of the tree: it is there only while they are, which then bring one too.
	local function isAtHand(group)
		local effect = effectOf(group.gemList[1])
		if group.source or not effect or not (effect.fromItem or effect.fromTree) then return true end
		for _, other in ipairs(build.skillsTab.socketGroupList) do
			local given = other.source and other.gemList[1] and effectOf(other.gemList[1])
			if given and given.id == effect.id then return true end
		end
		return false
	end
	local best, most, bare = nil, -1, nil
	for index, group in ipairs(build.skillsTab.socketGroupList) do
		if group.enabled and group.gemList[1] and group["set" .. set] ~= false then
			if group.source == "Default Attack" then
				bare = bare or index
			elseif isAtHand(group) then
				local read = measureGroup(build, index)
				if isPunch(read.skill) then
					bare = bare or index
				elseif read.damage > most then
					best, most = index, read.damage
				end
			end
		end
	end
	local isBare = not best
	best = best or bare
	if not best then return buildSnapshot(build) end
	local items, wasMain = build.itemsTab.activeItemSet, build.mainSocketGroup
	local wasSet = items.weaponSet
	local function remade()
		wipeGlobalCache()
		build.calcsTab:BuildOutput()
	end
	items.weaponSet, build.mainSocketGroup = set, best
	local done, res = pcall(function()
		remade()
		return buildSnapshot(build)
	end)
	items.weaponSet, build.mainSocketGroup = wasSet, wasMain
	remade()
	if not done then error(res, 0) end
	if isBare and res.stats and res.stats.offence then res.stats.offence = { skills = {} } end
	return res
end

function api_recalc(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		build.buildFlag = true
		nextFrame()
		local set = jsonPayload and (dkjson.decode(jsonPayload) or {}).weaponSet
		local env = build.calcsTab.mainEnv
		local main = env.player.mainSkill
		-- Idle: the main skill does not work with the weapons in hand, or there is none.
		local isIdle = main and (isPunch(main) or main.activeEffect.statSet.skillFlags.disable)
		if set and (env.weaponSet ~= set or isIdle) then return snapshotWith(build, set) end
		return buildSnapshot(build)
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- O que o motor entende de cada peca colada, e em que lugar ela entra.
function api_read_pieces(jsonPayload)
	local other = inOtherSet(jsonPayload, api_read_pieces)
	if other then return other end
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		aheadOfLevel = opts.ahead == true
		local meter, made, results = planMeter(build), {}, {}
		local places, coming, paths = pieceSlots(build), {}, {}
		for _, closed in ipairs(closedSockets(build)) do
			places[#places + 1] = closed.slot
			paths[closed.slot] = closed.path
			coming[build.spec.nodes[tonumber(closed.slot:match("%d+$"))]] = true
		end
		for index, raw in ipairs(opts.pieces or {}) do
			local item = readPiece(raw)
			local one = { recognised = item ~= nil, places = {} }
			if item then
				one.name, one.type, one.level, one.unread = pieceName(item), item.type, item.requirements.level or 0, unreadLines(item)
				one.limit = jewelLimit(item)
				for _, slotName in ipairs(places) do
					local piece = (not paths[slotName] or item.type == "Jewel") and slotInUse(build, slotName, coming) and pieceFor(build, slotName, raw, meter.counted, made)
					if piece and piece.refused ~= "wrong-slot" then
						local lost = {}
						for _, move in ipairs(piece.moves) do
							-- Bater sem skill cada arma traz o seu.
							if not move.kept and move.group.source ~= "Default Attack" then lost[#lost + 1] = effectOf(move.gem).name end
						end
						for _, name in ipairs(piece.stopped) do lost[#lost + 1] = name end
						local outUnread = piece.worn and unreadLines(piece.worn) or {}
						for _, line in ipairs(piece.outToo and unreadLines(piece.outToo) or {}) do outUnread[#outUnread + 1] = line end
						one.unread = unreadLines(piece.item)
						local opens = 0
						if opensTree(piece.item) then
							local reach = jewelReach(build, { [slotName] = piece }, coming)
							for _, list in ipairs({ reach.loose, reach.near }) do
								for node in pairs(list) do if node.type == "Notable" and not node.alloc then opens = opens + 1 end end
							end
						end
						-- With nothing worn in this place, what comes off is the weapon that took both.
						local out, outToo = piece.worn or piece.outToo, piece.worn and piece.outToo
						one.places[#one.places + 1] = {
							slot = slotName, refused = piece.refused, path = paths[slotName] or {}, opens = opensTree(piece.item) and opens or nil, out = out and pieceName(out) or nil,
							outToo = outToo and pieceName(outToo) or nil, emptyHand = piece.emptyHand and true or nil, outUnread = outUnread, lostSkills = lost, newSkills = piece.news, runes = piece.runes, anoint = piece.anoint,
						}
					end
				end
			end
			results[index] = one
		end
		return { ok = true, pieces = results }
	end)
	aheadOfLevel = false
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- O mesmo mod, qualquer que seja o valor, mesmo quando o texto traz a faixa dele.
local function rangeTemplate(line)
	return modTemplate((line:gsub("%(%-?%d+%.?%d*%-%-?%d+%.?%d*%)", "0")))
end

-- O mesmo item, sem contar as runas. O PoB guarda a posicao na faixa e nao o valor, entao sobra um arredondamento.
local function sameRolls(a, b)
	local left = wornRolls(b)
	for key, value in pairs(wornRolls(a)) do
		if not left[key] or math.abs(left[key] - value) > math.max(1, 0.02 * value) then return false end
		left[key] = nil
	end
	return next(left) == nil
end

-- Onde a pessoa ja usa este item, nos dois conjuntos de armas, e se ele continua igual. O nome de um raro e sorteado: nome
-- e base iguais sao o mesmo item, mesmo que ela tenha mexido nele depois. Um arquivo pode trazer a peca sem o nome do
-- jogo, e ai so os valores iguais dizem que e ela.
local function wornCopy(build, item)
	local unnamed
	for _, slotName in ipairs(pieceSlots(build)) do
		local slot = build.itemsTab.slots[slotName]
		local worn = slot and (slotInUse(build, slotName) or slot.weaponSet) and build.itemsTab.items[slot.selItemId]
		if worn and worn.baseName == item.baseName and worn.rarity == item.rarity then
			local same, rare = sameRolls(item, worn), item.rarity == "RARE"
			if worn.title == item.title and (same or rare) then return slotName, same end
			if same and rare and next(wornRolls(item)) then unnamed = unnamed or slotName end
		end
	end
	return unnamed, unnamed ~= nil
end

-- As familias de mods que podem ter escrito esta linha no item, com os tiers do pior para o melhor.
local function familiesOf(item, template, present, tree)
	local families, list = {}, {}
	for id, mod in pairs(item.type == "Jewel" and data.itemMods.Jewel or data.itemMods.Item) do
		if (mod.type == "Prefix" or mod.type == "Suffix") and rollsOn(item, mod, tree) then
			local own, whole = nil, true
			for _, line in ipairs(mod) do
				local other = rangeTemplate(line)
				if other == template then own = line end
				whole = whole and present[other] ~= nil
			end
			if own and whole then
				local key = mod.type .. "|" .. mod.group
				local _, holes = template:gsub("#", "")
				local low, high = tierRange({ own }, holes)
				if low then
					if not families[key] then
						families[key] = {}
						list[#list + 1] = families[key]
					end
					table.insert(families[key], { id = id, low = low, high = high, level = mod.level or 1 })
				end
			end
		end
	end
	for _, tiers in ipairs(list) do
		table.sort(tiers, function(a, b) return a.level < b.level or a.level == b.level and (a.low < b.low or a.low == b.low and a.id < b.id) end)
	end
	return list
end

-- Os mods que so saem das arvores da Brecha, quando nenhum outro escreve esta linha.
local function likelyFamilies(item, template, present)
	for _, tree in ipairs({ false, "minion", "caster" }) do
		local families = familiesOf(item, template, present, tree)
		if #families > 0 then return families end
	end
	return {}
end

-- Contado do melhor tier. Nil quando o texto nao deixa certeza: dois mods podem somar na mesma linha.
local function tierOf(item, template, value, present)
	local families, named = likelyFamilies(item, template, present), {}
	for _, side in ipairs({ item.prefixes, item.suffixes }) do
		for _, affix in ipairs(side) do if affix.modId then named[affix.modId] = true end end
	end
	if next(named) then
		local found, count = nil, 0
		for _, tiers in ipairs(families) do
			for index, tier in ipairs(tiers) do
				if named[tier.id] then found, count = { #tiers - index + 1, #tiers }, count + 1 end
			end
		end
		if count == 1 then return found[1], found[2] end
	end
	-- Um catalisador aumenta o valor escrito, que deixa de caber no tier.
	if #families ~= 1 or (item.catalystQuality or 0) > 0 then return nil end
	for index, tier in ipairs(families[1]) do
		if value >= tier.low - 0.01 and value <= tier.high + 0.01 then return #families[1] - index + 1, #families[1] end
	end
	-- Corromper ou santificar leva o valor alem do melhor tier.
	local best = families[1][#families[1]]
	if best and value > best.high then return 1, #families[1] end
	return nil
end

-- Com que tier do mod mais forte da linha o valor escrito se compara, venha ele de um mod ou da soma de dois.
local function likeTierOf(item, template, value, present)
	local main
	for _, tiers in ipairs(likelyFamilies(item, template, present)) do
		local better = main and tiers[#tiers].high > main[#main].high
		if not main or better and (#tiers >= 4 or #main < 4) or #main < 4 and #tiers >= 4 then main = tiers end
	end
	if not main then return nil end
	for index = #main, 2, -1 do
		if value >= main[index].low - 0.01 then return #main - index + 1, #main end
	end
	return #main, #main
end

local function tradeCategoryOf(build, item, scan)
	if item.type == "Jewel" then return scan.helpers.getTradeCategory("Jewel", item) end
	for _, slotName in ipairs(PIECE_SLOTS) do
		if build.itemsTab.slots[slotName] and build.itemsTab:IsItemValidForSlot(item, slotName) then
			return tradeCategoryIn(scan, slotName, item)
		end
	end
end

-- O que da para dizer de um item so pelo texto dele, sem medir nada.
function api_piece_facts(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local item = readPiece(assert((dkjson.decode(jsonPayload) or {}).raw, "texto obrigatorio"))
		if not item then return { ok = true, recognised = false } end
		local scan, mods, present, ids = loadModScanData(), {}, wornRolls(item), {}
		local tradeCategory, category = tradeCategoryOf(build, item, scan)
		if category then
			for _, entry in pairs(scan.query.Explicit) do
				local template = entry[category] and scan.ids[entry.tradeMod.id] and not entry.invertOnNegative and modTemplate(entry.tradeMod.text)
				if template and present[template] then
					ids[template] = ids[template] or {}
					for _, id in ipairs(tradeIdVariants(entry.tradeMod.id, scan.ids)) do table.insert(ids[template], id) end
				end
			end
		end
		local seen, unique = {}, item.rarity == "UNIQUE" or item.rarity == "RELIC"
		for _, modLine in ipairs(item.explicitModLines) do
			local line = modLine.range and itemLib.applyRange(modLine.line, modLine.range, modLine.valueScalar) or modLine.line
			local template = modTemplate(line)
			-- O PoB guarda como mod o requisito de atributo do texto do jogo.
			if item:CheckModLineVariant(modLine) and present[template] and not seen[template] and not line:find("^[SDI]%a+: %d+") then
				seen[template] = true
				local tier, tiers, likeTier, likeTiers
				if not unique then
					tier, tiers = tierOf(item, template, present[template], present)
					likeTier, likeTiers = tier, tiers
					if not tier then likeTier, likeTiers = likeTierOf(item, template, present[template], present) end
				end
				table.sort(ids[template] or {})
				mods[#mods + 1] = { line = line, value = present[template], tier = tier, tiers = tiers, likeTier = likeTier, likeTiers = likeTiers, ids = ids[template] }
			end
		end
		local wornAt, same = wornCopy(build, item)
		return {
			ok = true, recognised = true, name = pieceName(item), title = item.title, base = item.baseName, unique = unique,
			kind = item.base.flask and "flask" or item.base.charm and "charm" or item.type == "Jewel" and "jewel" or "gear",
			level = item.requirements.level or 0, characterLevel = build.characterLevel or 1, category = tradeCategory,
			itemLevel = item.itemLevel, sockets = item.itemSocketCount or 0, wornAt = wornAt, same = same, mods = mods,
			-- Uma base normal vai ate 20 de qualidade e duas vagas a menos que o limite, que conta a que a corrupcao poe.
			exceptional = (item.quality or 0) > 20 or (item.itemSocketCount or 0) > math.max(0, (item.base.socketLimit or 2) - 2),
			otherSet = not same and otherSetFor(build, item) or nil,
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Uma skill que acerta so enfraquece o inimigo se a pessoa bater com ela, e o PoB conta isso como sempre ligado.
local function helpsUnaided(group)
	local skill = group.displaySkillList and group.displaySkillList[1]
	return skill ~= nil and not (skill.skillTypes[SkillType.Attack] or skill.skillTypes[SkillType.Damage])
end

-- Mede planos inteiros contra a build do arquivo.
function api_measure_plans(jsonPayload)
	local other = inOtherSet(jsonPayload, api_measure_plans)
	if other then return other end
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		aheadOfLevel = opts.ahead == true
		local startedAt, only, results = GetTime(), tonumber(opts.group), {}
		local meter = planMeter(build)
		local cursor, first = math.max(1, math.floor(tonumber(opts.cursor) or 1)), true
		local plans = opts.plans or {}
		local from, fromParts
		if opts.base then
			local touched = {}
			for index = cursor, #plans do
				for _, swap in ipairs(plans[index].supports or {}) do touched[swap.group] = true end
			end
			from, fromParts = meter.read(opts.base, nil, touched)
			assert(from, "plano de partida invalido")
		end
		while plans[cursor] and (first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local new, parts = meter.read(plans[cursor], only)
			local result = new and meter.compare(new, parts, only) or { holds = false }
			if new and opts.ahead then result.better = worsened(meter.worn, new) end
			if new and from then result.since = meter.compare(new, parts, only, from, fromParts) end
			results[#results + 1] = result
			cursor, first = cursor + 1, false
		end
		local helpers, hitting = {}, {}
		for index, group in ipairs(build.skillsTab.socketGroupList) do
			if group.enabled and group.gemList[1] and not isValueInArray(meter.counted, index) then
				local list = helpsUnaided(group) and helpers or hitting
				list[#list + 1] = index
			end
		end
		return { ok = true, measured = meter.measured, counted = meter.counted, helpers = helpers, hitting = hitting, minion = meter.wornOutput.Minion ~= nil, results = results, nextCursor = plans[cursor] and cursor or nil }
	end)
	aheadOfLevel = false
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- O texto de cada peca que um plano muda, como o PoB a guarda, para escrever o plano na copia da build.
function api_plan_texts(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local pieces = assert(planMeter(build).pieces(assert(opts.plan, "plano obrigatorio")), "plano que o jogo nao aceita")
		local items = {}
		for slotName, piece in pairs(pieces) do items[#items + 1] = { slot = slotName, raw = piece.item:BuildRaw() } end
		table.sort(items, function(a, b) return a.slot < b.slot end)
		return { ok = true, items = items, weaponSet = build.calcsTab.mainEnv.weaponSet }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Tudo o que a busca precisa somar, com o menor valor aceito de cada numero.
local function planValues(read)
	local values = { hits = read.hits, damage = read.damage, toughness = read.toughness, spiritLeft = -read.spiritUsed }
	for name, value in pairs(read.watched) do values["=" .. name] = value end
	for name, value in pairs(read.spare) do values["+" .. name] = value end
	return values
end

local function planFloors(worn)
	local floors = { spiritLeft = -1.01 * worn.spiritUsed }
	for name, value in pairs(worn.watched) do floors["=" .. name] = value - slack(name, value) end
	for name, value in pairs(worn.spare) do floors["+" .. name] = math.min(0, value) end
	return floors
end

-- Entre as runas iguais de forca diferente, a Greater e a que se acha facil. As raras so entram quando a pessoa pede.
local RUNE_TIERS = { Lesser = 1, Greater = 3, Perfect = 4 }

local function runeFamily(name)
	local tier, rest = name:match("^(%a+) (.+)$")
	if RUNE_TIERS[tier] then return rest, RUNE_TIERS[tier] end
	return name, 2
end

local function runeIsRead(build, rune)
	for index, line in ipairs(rune.lines) do
		local mod = rune.modLines[index]
		if not line:find("^Bonded: ") and (not mod or mod.extra or asksToAct({ sd = { line }, modList = mod.modList }, build)) then return false end
	end
	return true
end

local function runeOptions(build, item, rare)
	local best, list = {}, {}
	for _, rune in ipairs((runesFor(build, item))) do
		local family, tier = runeFamily(rune.name)
		if runeIsRead(build, rune) and (rare or tier < 4 and not runeLimit(rune.name)) and (not best[family] or best[family].tier < tier) then
			best[family] = { tier = tier, rune = rune }
		end
	end
	for _, one in pairs(best) do list[#list + 1] = one.rune end
	table.sort(list, function(a, b) return a.name < b.name end)
	return list
end

local function plainLines(lines)
	local list = {}
	for _, line in ipairs(lines) do
		if not line:find("^Bonded: ") then list[#list + 1] = line end
	end
	return list
end

-- As passivas que da para ungir, com o que cada uma muda sozinha na skill principal: serve so para escolher quais medir.
function api_anoint_values(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local startedAt, list, spec = GetTime(), {}, build.spec
		for _, node in pairs(spec.nodes) do
			if node.recipe and node.recipe[1] and node.type == "Notable" and not node.alloc and not node.ascendancyName and nodeIsRead(node, build)
				and (spec.tree.notableMap[node.dn:lower()] or {}).id == node.id then
				list[#list + 1] = node
			end
		end
		table.sort(list, function(a, b) return a.id < b.id end)
		local calc, wornOutput = build.calcsTab:GetMiscCalculator()
		local now, results = readOutput(wornOutput), {}
		local first = math.max(1, math.floor(tonumber(opts.cursor) or 1))
		local cursor = first
		while list[cursor] and (cursor == first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local node = list[cursor]
			tidyMemory()
			local gain = compared(readOutput(calc({ addNodes = { [node] = true } })), now)
			if showsEffect(gain) then results[#results + 1] = { name = node.dn, stats = node.sd or {}, recipe = node.recipe, gain = gain } end
			cursor = cursor + 1
		end
		return { ok = true, anoints = results, nextCursor = list[cursor] and cursor or nil }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Em volta de um plano, com as vagas de runa vazias e sem uncao, o que cada runa e cada uncao muda sozinha.
function api_craft_effects(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local plan, startedAt = opts.plan or {}, GetTime()
		local meter, slots, bare, limits = planMeter(build), {}, { runes = {} }, {}
		local whole = assert(meter.pieces({ items = plan.items, add = plan.add }), "peca recusada")
		local probes = { {} }
		-- A peca de agora pode estar acima do nivel da pessoa: o jogo nao deixa mexer nela, e ela fica como esta.
		local function canCraft(craft)
			craft.items, craft.add = plan.items, plan.add
			return meter.pieces(craft) ~= nil
		end
		for _, slotName in ipairs(PIECE_SLOTS) do
			local item = (not opts.only or opts.only == slotName) and slotInUse(build, slotName) and (whole[slotName] and whole[slotName].item or build.itemsTab.items[build.itemsTab.slots[slotName].selItemId])
			if item and (item.itemSocketCount or 0) > 0 then
				local one = { slot = slotName, sockets = {}, options = {} }
				local wanted, seen = runeOptions(build, item, opts.rare), {}
				local byName = {}
				for _, rune in ipairs((runesFor(build, item))) do byName[rune.name] = rune end
				for index, open in ipairs(openSockets(build, item)) do
					local now = item.runes[index] or "None"
					-- Uma runa que o PoB nao entende inteira fica onde esta.
					one.sockets[index] = { open = open and canCraft({ runes = { { slot = slotName, socket = index, rune = "None" } } }) and (now == "None" or byName[now] and runeIsRead(build, byName[now]) or false), now = now }
					if one.sockets[index].open then
						bare.runes[#bare.runes + 1] = { slot = slotName, socket = index, rune = "None" }
						one.first = one.first or index
						if byName[now] then table.insert(wanted, 1, byName[now]) end
					end
				end
				for _, rune in ipairs(one.first and wanted or {}) do
					if not seen[rune.name] then
						seen[rune.name] = true
						local key, most = runeLimit(rune.name)
						probes[#probes + 1] = { slot = slotName, socket = one.first, rune = rune.name }
						one.options[#one.options + 1] = { name = rune.name, lines = plainLines(rune.lines), limitKey = key, limit = most, effect = #probes }
					end
				end
				if one.first then slots[#slots + 1] = one end
			end
		end
		-- As runas que nao saem do lugar tambem contam para o limite.
		if bare.runes[1] then limits = runeCounts(build, assert(meter.pieces({ items = plan.items, add = plan.add, runes = bare.runes }), "peca recusada")) end
		local anoints, amulet = {}, whole["Amulet"] and whole["Amulet"].item or slotInUse(build, "Amulet") and build.itemsTab.items[build.itemsTab.slots["Amulet"].selItemId]
		local anointNow = amulet and anointed(amulet) and (anointed(amulet):gsub("^Allocates ", "")) or nil
		local nowNode = anointNow and build.spec.tree.notableMap[anointNow:lower()]
		if opts.anoints and opts.anoints[1] and amulet and canAnoint(amulet) and canCraft({ anoint = "" }) and (not anointNow or nowNode and nodeIsRead(build.spec.nodes[nowNode.id] or nowNode, build)) then
			bare.anoint = ""
			local names, seen = { unpack(opts.anoints) }, {}
			if anointNow then table.insert(names, 1, anointNow) end
			for _, name in ipairs(names) do
				if not seen[name] then
					seen[name] = true
					probes[#probes + 1] = { anoint = name }
					anoints[#anoints + 1] = { name = name, effect = #probes }
				end
			end
		end
		local first = math.max(1, math.floor(tonumber(opts.cursor) or 1))
		local cursor, effects = first, {}
		while probes[cursor] and (cursor == first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local one = probes[cursor]
			local runes = {}
			for index, socket in ipairs(bare.runes) do
				runes[index] = socket.slot == one.slot and socket.socket == one.socket and { slot = one.slot, socket = one.socket, rune = one.rune } or socket
			end
			local try = {}
			for name, value in pairs(plan) do try[name] = value end
			try.runes, try.anoint = runes, one.anoint or bare.anoint
			local read = meter.read(try)
			effects[#effects + 1] = read and planValues(read) or false
			cursor = cursor + 1
		end
		return {
			ok = true, slots = first == 1 and slots or nil, anoints = first == 1 and anoints or nil, anointNow = anointNow, used = first == 1 and limits or nil,
			effects = effects, floors = planFloors(meter.worn), minion = meter.wornOutput.Minion ~= nil, nextCursor = probes[cursor] and cursor or nil,
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Uma peca realista nao tem tudo no maximo: de cada familia de mods, um nivel a uns 70% do caminho.
local COMMON_TIER, GREAT_TIER = 0.7, 1

local function affixesFor(item, level, opts)
	local families = {}
	for _, mod in pairs(item.type == "Jewel" and data.itemMods.Jewel or data.itemMods.Item) do
		if (mod.type == "Prefix" or mod.type == "Suffix") and math.floor((mod.level or 1) * 0.8) <= level and rollsOn(item, mod, opts.breachTree) then
			local key = mod.type .. "|" .. mod.group
			families[key] = families[key] or {}
			table.insert(families[key], mod)
		end
	end
	local list = {}
	for key, tiers in pairs(families) do
		table.sort(tiers, function(a, b) return a.level < b.level or a.level == b.level and tostring(a.affix) < tostring(b.affix) end)
		local mod = tiers[math.max(1, math.floor(#tiers * (opts.great and GREAT_TIER or COMMON_TIER) + 0.5))]
		local lines = {}
		for index, line in ipairs(mod) do lines[index] = itemLib.applyRange(line, 0.5) end
		list[#list + 1] = { key = key, affix = mod.type:lower(), group = mod.group, lines = lines, mod = mod }
	end
	table.sort(list, function(a, b) return a.key < b.key end)
	return list
end

-- O diamante aceita os mods de todas as joias; `bases` diz em quais das outras cada mod tambem sai.
local PLAIN_JEWELS = { "Ruby", "Emerald", "Sapphire" }

local function bareJewel(base)
	return new("Item"):Item("Rarity: RARE\nAlvo\n" .. base .. "\nImplicits: 0")
end

local function jewelBases(mod)
	local bases = {}
	for _, name in ipairs(PLAIN_JEWELS) do
		if bareJewel(name):GetModSpawnWeight(mod) > 0 then bases[#bases + 1] = name end
	end
	return bases
end

-- O que cada mod muda sozinho numa peca vazia da mesma base, em todos os lugares, para a busca somar.
function api_piece_affixes(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local startedAt, slots, probes, plain = GetTime(), {}, {}, nil
		local closed, places, coming, path = closedSockets(build), pieceSlots(build), {}, {}
		local hasPlain = false
		for _, slotName in ipairs(places) do
			local socket = build.spec.nodes[tonumber(slotName:match("^Jewel (%d+)$"))]
			hasPlain = hasPlain or socket and socket.type == "Socket" and not changesTree(build.itemsTab.items[build.itemsTab.slots[slotName].selItemId]) or false
		end
		-- Sem nenhum encaixe comum aberto, os mods de joia sao medidos no fechado mais perto, como se ja estivesse pego.
		local standIn = not hasPlain and closed[1] or nil
		if standIn then
			places[#places + 1] = standIn.slot
			for _, id in ipairs(standIn.path) do coming[build.spec.nodes[id]], path[build.spec.nodes[id]] = true, true end
		end
		for _, slotName in ipairs(places) do
			local inUse, isJewel = slotInUse(build, slotName, coming), slotName:find("^Jewel ") ~= nil
			local worn = inUse and build.itemsTab.items[build.itemsTab.slots[slotName].selItemId]
			if inUse and (isJewel and not changesTree(worn) or worn and worn.base) then
				local bare = isJewel and bareJewel("Diamond") or bareItem(worn)
				bare.corrupted, bare.title = false, "Alvo"
				-- Uma peca de verdade vem com os implicitos da base; bareItem so guarda a skill dela.
				for _, modLine in ipairs(not isJewel and worn.implicitModLines or {}) do
					if not modLine.line:find("^Grants Skill") then table.insert(bare.implicitModLines, modLine) end
				end
				local lost = {}
				for _, move in ipairs((grantedBy(build, slotName, bare, worn))) do
					if not move.kept then lost[#lost + 1] = effectOf(move.gem).name end
				end
				local one = {
					slot = slotName, out = worn and pieceName(worn) or nil, base = bare.baseName, most = isJewel and 2 or 3,
					outUnread = worn and unreadLines(worn) or {}, lostSkills = lost, raw = bare:BuildRaw(), affixes = {},
					closed = standIn ~= nil and slotName == standIn.slot, plain = isJewel and build.spec.nodes[tonumber(slotName:match("%d+$"))].type == "Socket",
				}
				slots[#slots + 1] = one
				probes[#probes + 1] = { slot = one, lines = {} }
				one.bare = #probes
				-- Um mod vale o mesmo em todo encaixe comum de joia: basta medir no primeiro.
				local isPlain = one.plain
				if isPlain and plain then one.affixes, one.affixesBare = plain.affixes, plain.bare end
				for _, affix in ipairs(one.affixesBare and {} or affixesFor(bare, build.characterLevel or 1, opts)) do
					probes[#probes + 1] = { slot = one, lines = affix.lines }
					one.affixes[#one.affixes + 1] = {
						affix = affix.affix, group = affix.group, lines = affix.lines, effect = #probes, bases = isJewel and jewelBases(affix.mod) or nil,
					}
				end
				if isPlain then plain = plain or one end
			end
		end
		local meter, made = planMeter(build), {}
		local first = math.max(1, math.floor(tonumber(opts.cursor) or 1))
		local cursor, effects = first, {}
		while probes[cursor] and (cursor == first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local one = probes[cursor]
			local raw = one.lines[1] and (one.slot.raw .. "\n" .. table.concat(one.lines, "\n")) or one.slot.raw
			local piece = pieceFor(build, one.slot.slot, raw, meter.counted, made)
			local read = not piece.refused and withPieces(build, { [one.slot.slot] = piece }, function() return meter.measure(one.slot.closed and path or nil, nil, true) end)
			effects[#effects + 1] = read and planValues(read) or false
			cursor = cursor + 1
		end
		return {
			ok = true, slots = first == 1 and slots or nil, closed = first == 1 and closed or nil, effects = effects, floors = planFloors(meter.worn), worn = planValues(meter.worn),
			minion = meter.wornOutput.Minion ~= nil, nextCursor = probes[cursor] and cursor or nil,
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- O que mudar em uma peca que a pessoa usa: a mesma peca com um mod a mais, ou melhor, e o resto como esta. Pedidos curtos,
-- porque o Ctrl+C de um item espera o que estiver em andamento.
do
	local WISH_BUDGET_MS = 150
	-- Uma joia rara tem dois mods de cada lado; uma peca, tres.
	local function mostOnSide(item) return item.type == "Jewel" and 2 or 3 end

	-- Quem escreveu cada linha da peca. Sem certeza, a linha conta dos dois lados e fica onde esta: nunca sobra uma vaga que nao existe.
	local function wornAffixes(item)
		local present, list, every = wornRolls(item), {}, {}
		local count, groups = { Prefix = 0, Suffix = 0 }, {}
		local mods = item.type == "Jewel" and data.itemMods.Jewel or data.itemMods.Item
		for index, modLine in ipairs(item.explicitModLines) do
			local line = modLine.range and itemLib.applyRange(modLine.line, modLine.range, modLine.valueScalar) or modLine.line
			if item:CheckModLineVariant(modLine) and not line:find("^[SDI]%a+: %d+") then
				every[#every + 1] = { index = index, line = line }
				local template, sides = modTemplate(line), {}
				local families = present[template] and likelyFamilies(item, template, present) or {}
				for _, tiers in ipairs(families) do
					local mod = mods[tiers[1].id]
					sides[mod.type], groups[mod.group] = true, true
				end
				for side in pairs(count) do
					if sides[side] or #families == 0 then count[side] = count[side] + 1 end
				end
				local own = #families == 1 and mods[families[1][1].id]
				if own and #own == 1 and not modLine.extra then
					list[#list + 1] = { index = index, line = line, value = present[template], side = own.type, key = own.type .. "|" .. own.group }
				end
			end
		end
		return list, count, groups, every
	end

	-- A peca como esta, com `lines` no lugar da linha `gone`.
	local function wornWith(worn, gone, lines)
		local item = new("Item"):Item(worn:BuildRaw())
		item.rarity, item.title, item.crafted = "RARE", item.title or "Alvo", false
		item.prefixes, item.suffixes = {}, {}
		if gone then table.remove(item.explicitModLines, gone) end
		for _, line in ipairs(lines) do table.insert(item.explicitModLines, { line = line }) end
		item:BuildAndParseRaw()
		return item:BuildRaw()
	end

	local function wishesFor(worn, level)
		local list, affixes = {}, affixesFor(worn, level, {})
		local own, count, groups, every = wornAffixes(worn)
		local most = mostOnSide(worn)
		-- Cada linha de hoje diz o que da, mesmo a que vem de mais de um mod e por isso nao cede o lugar.
		local byIndex = {}
		for _, one in ipairs(own) do byIndex[one.index] = one end
		for _, one in ipairs(every) do list[#list + 1] = { gone = byIndex[one.index] or one, lines = {} } end
		for _, affix in ipairs(affixes) do
			local side, mine = affix.mod.type, nil
			for _, one in ipairs(own) do if one.key == affix.key then mine = one end end
			local wish = { affix = affix.affix, key = affix.key, lines = affix.lines }
			if mine then
				local _, holes = modTemplate(affix.lines[1]):gsub("#", "")
				local value = #affix.lines == 1 and tierRange(affix.lines, holes)
				-- O que uma peca realista teria ali no nivel da pessoa: a medida do tamanho do numero de hoje.
				if value then mine.usual = { line = affix.lines[1], value = value } end
				if value and value > mine.value then
					wish.gone, wish.better = mine, true
					list[#list + 1] = wish
				end
			elseif not groups[affix.group] and count[side] < most then
				list[#list + 1] = wish
			elseif not groups[affix.group] then
				for _, one in ipairs(own) do
					if one.side == side then list[#list + 1] = { affix = wish.affix, key = wish.key, lines = wish.lines, gone = one } end
				end
			end
		end
		return list, { prefix = math.max(0, most - count.Prefix), suffix = math.max(0, most - count.Suffix) }
	end

	-- So os mods que podem dar isto, e as provas do que se perde em cada linha.
	local GIVES = { str = { "Strength", "Attributes" }, dex = { "Dexterity", "Attributes" }, int = { "Intelligence", "Attributes" }, spirit = { "Spirit" } }
	local function onlyGiving(wishes, need)
		local words, list = assert(GIVES[need], "falta desconhecida"), {}
		for _, wish in ipairs(wishes) do
			local gives = wish.key == nil
			for _, line in ipairs(wish.lines) do
				for _, word in ipairs(words) do gives = gives or line:find(word, 1, true) ~= nil end
			end
			if gives then list[#list + 1] = wish end
		end
		return list
	end

	function api_piece_wishes(jsonPayload)
		local ok, res = pcall(function()
			local build = assert(state.build, "build nao carregada")
			local opts = dkjson.decode(jsonPayload) or {}
			local slotName = assert(opts.slot, "slot obrigatorio")
			local slot = build.itemsTab.slots[slotName]
			local worn = slot and slotInUse(build, slotName) and build.itemsTab.items[slot.selItemId]
			local isJewel = slotName:find("^Jewel %d+$") ~= nil
			-- Num encaixe comum e vazio, o que vale e o que uma joia qualquer daria ali.
			if isJewel and not worn and slot and slotInUse(build, slotName) and build.spec.nodes[tonumber(slotName:match("%d+$"))].type == "Socket" then
				worn = bareJewel("Diamond")
			end
			if not worn or not worn.base or not isJewel and not isValueInArray(PIECE_SLOTS, slotName) or isJewel and (changesTree(worn) or opensTree(worn)) then
				return { ok = true, supported = false }
			end
			if worn.rarity == "UNIQUE" or worn.rarity == "RELIC" then return { ok = true, supported = true, unique = true } end
			local startedAt, level = GetTime(), math.min(build.characterLevel or 1, tonumber(opts.level) or 100)
			-- A peca que ja esta no lugar nao e recusada por pedir mais nivel: a da build vem antes de a pessoa chegar la. Os mods seguem o nivel dela.
			aheadOfLevel = (worn.requirements.level or 0) > (build.characterLevel or 1)
			local wishes, room = wishesFor(worn, level)
			if opts.only then wishes = onlyGiving(wishes, opts.only) end
			local meter, made = planMeter(build), {}
			local function readWith(raw)
				local piece = pieceFor(build, slotName, raw, meter.counted, made)
				return not piece.refused and withPieces(build, { [slotName] = piece }, function() return meter.measure(nil, nil, true) end) or nil
			end
			local today = assert(readWith(wornWith(worn, nil, {})), "a peca em uso nao foi lida")
			local before = planValues(today)
			local first = math.max(1, math.floor(tonumber(opts.cursor) or 1))
			local cursor, results = first, {}
			while wishes[cursor] and (cursor == first or GetTime() - startedAt < WISH_BUDGET_MS) do
				local wish = wishes[cursor]
				local new = readWith(wornWith(worn, wish.gone and wish.gone.index, wish.lines))
				local result = { holds = false }
				if new then
					result = meter.compare(new, {}, nil, today)
					local after = planValues(new)
					result.after = {}
					for name, value in pairs(after) do
						if math.abs(value - (before[name] or 0)) > 1e-9 then result.after[name] = value end
					end
				end
				result.key, result.affix, result.better = wish.key, wish.affix, wish.better
				if not wish.key and wish.gone and wish.gone.usual then result.value, result.usual = wish.gone.value, wish.gone.usual end
				result.lines, result.gone = wish.lines, wish.gone and wish.gone.line or nil
				results[#results + 1] = result
				cursor = cursor + 1
			end
			return {
				ok = true, supported = true, level = level, room = room, before = before, minion = meter.wornOutput.Minion ~= nil, skill = meter.skill,
				results = results, nextCursor = wishes[cursor] and cursor or nil,
			}
		end)
		aheadOfLevel = false
		return toJson(ok and res or { ok = false, error = tostring(res) })
	end
end

local function planKind(node)
	if node.isAttribute then return "attribute" end
	return node.type:lower()
end

-- Pontos que a busca pode devolver: nunca joia, ascendencia, keystone nem o que so vale para o outro conjunto de armas.
local function movable(node, mainSet, reach)
	return node.alloc and not node.isQuestReward and not node.ascendancyName and ((node.allocMode or 0) == 0 or node.allocMode == mainSet)
		and (node.type == "Normal" or node.type == "Notable") and not node.containJewelSocket and not node.unlockConstraint
		and not node.isMultipleChoiceVariant and (reach.loose[node] or #(node.intuitiveLeapLikesAffecting or {}) == 0)
end

-- O que cada ponto muda sozinho em volta de um plano. Pontos iguais sao medidos uma vez so.
function api_node_effects(jsonPayload)
	-- poe2: a copied item waits for the whole answer, and the next one goes on from here.
	local NODE_BUDGET_MS = 90
	local other = inOtherSet(jsonPayload, api_node_effects)
	if other then return other end
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		aheadOfLevel = opts.ahead == true
		local plan, startedAt = opts.plan or {}, GetTime()
		local nodes = planNodes(build, plan)
		local spec, list, probes, known, mainSet = build.spec, {}, {}, {}, build.calcsTab.mainEnv.weaponSet
		local inRadius, filled = {}, {}
		for _, jewel in ipairs(build.calcsTab.mainEnv.radiusJewelList or {}) do
			for id in pairs(jewel.nodes or {}) do inRadius[id] = true end
		end
		for _, one in ipairs(plan.items or {}) do
			filled[one.slot] = true
			local socket = spec.nodes[tonumber(one.slot:match("^Jewel (%d+)$"))]
			local jewel = socket and readPiece(one.raw)
			if opensTree(jewel) and not jewel.jewelData.funcList then jewel = nil end
			for id in pairs(jewel and jewel.jewelRadiusIndex and (socket.nodesInRadius or {})[jewel.jewelRadiusIndex] or {}) do inRadius[id] = true end
		end
		local function probe(node, act, attribute)
			local key = table.concat({ act, attribute or "", node.type, tostring(node.isAttribute), tostring(nodeIsRead(node, build)), node.modKey or "", inRadius[node.id] and node.id or "" }, "|")
			if not known[key] then
				probes[#probes + 1] = { node = node, act = act, attribute = attribute }
				known[key] = #probes
			end
			return known[key]
		end
		local meter = planMeter(build)
		local pieces = assert(meter.pieces(plan), "peca recusada")
		local reach = jewelReach(build, pieces, nodes.real, nodes.gone)
		local copies = {}
		for node in pairs(nodes.add) do copies[node.id] = node end
		local sorted = {}
		for _, node in pairs(spec.nodes) do
			if node.alloc and not node.ascendancyName or usable(node, reach) or reach.starts[node] then sorted[#sorted + 1] = node end
		end
		table.sort(sorted, function(a, b) return a.id < b.id end)
		for _, node in ipairs(sorted) do
			local now = copies[node.id] or node
			local taken = copies[node.id] ~= nil or (node.alloc and not nodes.gone[node])
			local one = { id = node.id, name = node.dn, kind = planKind(node), taken = node.alloc == true, set = (node.allocMode or 0) == 0 and "both" or node.allocMode == mainSet and "main" or "other", links = {} }
			if not taken and not node.alloc then one.set = "both" end
			if reach.loose[node] then one.loose = true end
			-- O outro comeco da arvore nao custa ponto: ele so deixa um caminho sair dali.
			if reach.starts[node] then one.taken = true end
			for _, other in ipairs(node.linked or {}) do
				if (other.alloc and not other.ascendancyName) or usable(other, reach) or reach.starts[other] then one.links[#one.links + 1] = other.id end
			end
			one.free = node.type ~= "ClassStart" and node.alloc and movable(node, mainSet, reach) or not node.alloc and node.type ~= "ClassStart" and (node.isAttribute or nodeIsRead(node, build))
			-- Um ponto de atributo ainda sem escolha nao da nada, e pode sair ou ser escolhido.
			local clear = ATTRIBUTES[node.dn] or not node.modList or not node.modList[1]
			if node.isAttribute and node.alloc and (inRadius[node.id] or not clear) then one.free = false end
			if filled["Jewel " .. node.id] then one.free = false end
			if one.free then
				if node.isAttribute then
					one.attribute = node.alloc and ATTRIBUTES[node.dn] and node.dn or nil
					one.options = {}
					for _, attribute in ipairs({ "Strength", "Dexterity", "Intelligence" }) do
						local copy = withAttribute(node, attribute)
						if not inRadius[node.id] then copy.id = -1 end
						one.options[attribute] = probe(copy, "add", attribute)
					end
				else
					one.effect = probe(now, taken and "remove" or "add")
				end
			end
			list[#list + 1] = one
		end

		local player, minion = build.calcsTab.mainEnv.player.modDB, build.calcsTab.mainEnv.minion and build.calcsTab.mainEnv.minion.modDB
		local gems = planGems(build, plan, {})
		local cursor, first, effects = math.max(1, math.floor(tonumber(opts.cursor) or 1)), true, {}
		local before
		withPieces(build, pieces, function() return withGems(gems, function() return withGemLevels(build, plan, function()
			local gemsMoved = next(gems) ~= nil or next(pieces) ~= nil or next(plan.gems or {}) ~= nil
			local function around(change)
				local add, remove = {}, {}
				for node in pairs(nodes.add) do add[node] = true end
				for node in pairs(nodes.remove) do remove[node] = true end
				if change then change(add, remove) end
				return planValues(meter.measure(add, remove, gemsMoved))
			end
			before = around()
			while probes[cursor] and (first or GetTime() - startedAt < NODE_BUDGET_MS) do
				local one = probes[cursor]
				local after = around(function(add, remove)
					if one.act == "add" then add[one.node] = true
					elseif add[one.node] then add[one.node] = nil
					else remove[one.node] = true end
				end)
				local delta, seen = {}, false
				for name, was in pairs(before) do
					local by = (after[name] or 0) - was
					if math.abs(by) > 1e-9 * math.max(1, math.abs(was)) then
						delta[name] = by
						seen = true
					end
				end
				-- Um ponto que o motor nao ve por inteiro pode valer mais na luta: ele fica onde esta.
				local hidden = one.act == "remove" and (not seen or not nodeIsRead(one.node, build) or nodeWaits(one.node, player, minion))
				effects[#effects + 1] = { delta = delta, hidden = hidden }
				cursor, first = cursor + 1, false
			end
		end) end) end)
		return {
			ok = true, nodes = (tonumber(opts.cursor) or 1) <= 1 and list or nil,
			mostSetPoints = (build.maxWeaponSets or 0) + (build.calcsTab.mainOutput.PassivePointsToWeaponSetPoints or 0), effects = effects, before = before, floors = planFloors(meter.worn), worn = planValues(meter.worn),
			minion = meter.wornOutput.Minion ~= nil, skill = meter.skill, nextCursor = probes[cursor] and cursor or nil,
		}
	end)
	aheadOfLevel = false
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- A ascendencia: os pontos que a pessoa tem, e cada conjunto que caberia neles. Mudar isso muda o jeito de jogar, entao
-- so se mede quando ela pede.
local ASCENDANCY_POINTS = 8

-- Algumas ascendencias (Abyssal Lich) ocupam os mesmos pontos de outra, com outro efeito em parte deles. O PoB so troca
-- o efeito quando a pessoa troca de ascendencia, entao aqui cada ponto aparece como seria em `name`.
local function ascendancyNodes(spec, name)
	local base = name
	for _, class in pairs(spec.curClass.classes or {}) do
		if class.name == name then base = class.replace or name end
	end
	local start, nodes = nil, {}
	for id, node in pairs(spec.nodes) do
		if node.ascendancyName == base then
			local plain = spec.tree.nodes[id] or node
			local as = plain.options and plain.options[name] or plain
			local view = node
			if plain.isSwitchable and table.concat(as.sd or {}, "|") ~= table.concat(node.sd or {}, "|") then
				view = setmetatable({
					dn = as.dn, sd = as.sd, mods = as.mods, modKey = as.modKey, modList = as.modList, keystoneMod = as.keystoneMod,
					unknown = as.unknown, extra = as.extra, alloc = false, allocMode = 0, real = node,
				}, { __index = node })
			end
			if node.type == "AscendClassStart" then start = view else nodes[#nodes + 1] = view end
		end
	end
	table.sort(nodes, function(a, b) return a.id < b.id end)
	return start, nodes
end

local function ascendancyFree(node)
	return node.isFreeAllocate == true
end

local function grantsSkill(node)
	for _, line in ipairs(node.sd or {}) do
		if line:find("Grants Skill", 1, true) then return true end
	end
	return false
end

function api_ascendancies()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local spec, list = build.spec, {}
		local measure = treeMeter(build, true)
		local now = measure()
		local env = build.calcsTab.mainEnv
		local player, minion = env.player.modDB, env.minion and env.minion.modDB
		for index = 1, 9 do
			local class = (spec.curClass.classes or {})[index]
			local start, nodes = nil, {}
			if class then start, nodes = ascendancyNodes(spec, class.name) end
			if start then
				local mine = spec.curAscendClassName
				local one, used = {
					name = class.name, current = class.name == mine, start = start.id, nodes = {},
					sameNodes = mine ~= nil and (class.replace == mine or class.replaceBy == mine),
				}, 0
				for _, node in ipairs(nodes) do
					local links = {}
					for _, other in ipairs(node.linked or {}) do
						if other.ascendancyName == node.ascendancyName then links[#links + 1] = other.id end
					end
					local plain = not node.isMultipleChoiceOption and not node.isMultipleChoiceVariant and not node.unlockConstraint
					-- Com o motor nao vendo tudo o que o ponto faz, o numero dele nao vale para comparar.
					local seen = plain and nodeIsRead(node, build) and not grantsSkill(node) and not nodeWaits(node, player, minion)
					if seen and node.type == "Notable" then
						local set, real = { [node] = true }, node.real
						local gone = real and real.alloc and { [real] = true } or nil
						seen = showsEffect(compared(measure(not node.alloc and set or nil, node.alloc and set or gone), gone and measure(nil, gone) or now))
					end
					if node.alloc and not ascendancyFree(node) then used = used + 1 end
					one.nodes[#one.nodes + 1] = {
						id = node.id, name = node.dn, kind = node.type:lower(), stats = node.sd or {}, links = links,
						taken = node.alloc == true, free = ascendancyFree(node), seen = seen, plain = plain,
					}
				end
				if one.current then one.used = used end
				list[#list + 1] = one
			end
		end
		return { ok = true, most = ASCENDANCY_POINTS, ascendancies = list }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

function api_measure_ascendancies(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts = dkjson.decode(jsonPayload) or {}
		local startedAt, spec, results = GetTime(), build.spec, {}
		local measure = treeMeter(build, true)
		local now, sets = measure(), opts.sets or {}
		local first = math.max(1, math.floor(tonumber(opts.cursor) or 1))
		local cursor = first
		while sets[cursor] and (cursor == first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local want, known = {}, {}
			local start, nodes = ascendancyNodes(spec, sets[cursor].ascendancy)
			want[assert(start, "ascendencia invalida")] = true
			for _, node in ipairs(nodes) do known[node.id] = node end
			for _, id in ipairs(sets[cursor].nodes) do want[assert(known[id], "no inexistente: " .. tostring(id))] = true end
			local add, remove = {}, {}
			for node in pairs(want) do if not node.alloc then add[node] = true end end
			for _, node in pairs(spec.allocNodes) do
				if node.ascendancyName and not want[node] then remove[node] = true end
			end
			local new = measure(next(add) and add or nil, next(remove) and remove or nil)
			results[#results + 1] = { gain = compared(new, now), worse = worsened(new, now), lacks = lacks(new, now) }
			cursor = cursor + 1
		end
		return { ok = true, results = results }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- O que o PoB le mas nao entende, e o que ele nem conta: nada disso entra nos numeros.
local function unreadItemLines(build, lines)
	for _, slotName in ipairs(pieceSlots(build)) do
		local slot = build.itemsTab.slots[slotName]
		local item = slot and build.itemsTab.items[slot.selItemId]
		if item then
			eachModLine(item, function(modLine)
				if modLine.extra then
					lines[#lines + 1] = { from = "item", slot = slotName, name = item.title or item.name, line = modLine.line }
				end
			end)
		end
	end
end

local function unreadNodeLines(build, lines)
	local ids = {}
	for id in pairs(build.spec.allocNodes) do ids[#ids + 1] = id end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local node = build.spec.allocNodes[id]
		-- Sem `extra` a linha foi lida, ou e so o nome de uma escolha ou de uma skill. Atributo e escolha a fazer.
		for index, line in ipairs(not node.isAttribute and node.sd or {}) do
			local mod = node.mods and node.mods[index]
			if mod and mod.extra then lines[#lines + 1] = { from = "passive", name = node.dn, line = line } end
		end
	end
end

-- Lacaios andam ate o alvo e usam mais de uma skill; o PoB conta uma so, sempre em cima do alvo.
local function minionFacts(build, index, group)
	local read = measureGroup(build, index)
	local minion = read.skill and read.skill.minion
	if not minion or read.hits <= 0 then return nil end
	local kind, others, unknown = minion.minionData, {}, 0
	for _, skill in ipairs(minion.activeSkillList) do
		if skill ~= minion.mainSkill then others[#others + 1] = skill.activeEffect.grantedEffect.name end
	end
	for _, id in ipairs(kind.skillList) do
		if not data.skills[id] then unknown = unknown + 1 end
	end
	return {
		group = index, name = kind.name, skill = minion.mainSkill.activeEffect.grantedEffect.name, others = others, unknown = unknown,
		hits = read.hits * math.max(1, numOrNil(group.gemList[1].count) or 1),
		-- O PoB guarda as duas em decimos de metro.
		metresPerSecond = (numOrNil(kind.baseMovementSpeed) or 0) / 10 * (numOrNil(read.watched["Minion.EffectiveMovementSpeedMod"]) or 1),
		reach = (numOrNil(kind.attackRange) or 0) / 10,
	}
end

function api_not_counted()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local lines, supports, idle, minions = {}, {}, {}, {}
		unreadItemLines(build, lines)
		unreadNodeLines(build, lines)
		for index, group in ipairs(build.skillsTab.socketGroupList) do
			if group.enabled and group.gemList[1] then
				for _, gem in ipairs(group.gemList) do
					local effect = effectOf(gem)
					if effect and effect.support and not fullyRead(effect) then
						supports[#supports + 1] = { group = index, name = gem.nameSpec }
					end
				end
				minions[#minions + 1] = minionFacts(build, index, group)
			end
		end
		for name, slot in pairs(build.itemsTab.slots) do
			local item = (name:find("^Flask") or name:find("^Charm")) and not slot.active and build.itemsTab.items[slot.selItemId]
			if item then idle[#idle + 1] = { slot = name, name = item.title or item.name } end
		end
		table.sort(idle, function(a, b) return a.slot < b.slot end)
		return { ok = true, lines = lines, supports = supports, idle = idle, minions = minions }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Do nivel da pessoa: o melhor movimento que uma bota pode ter, e o degrau logo abaixo, bem mais facil de achar.
local function bootSpeeds(boots, level)
	local speeds = {}
	for _, mod in pairs(data.itemMods.Item) do
		if mod.group == "MovementVelocity" and math.floor((mod.level or 1) * 0.8) <= level and rollsOn(boots, mod) then
			speeds[#speeds + 1] = tonumber(mod[1]:match("^(%d+)%% increased Movement Speed$"))
		end
	end
	table.sort(speeds)
	return speeds[#speeds], speeds[#speeds - 1] or speeds[#speeds]
end

local function ownSpeed(item)
	local speed = 0
	eachModLine(item, function(modLine)
		for _, mod in ipairs(modLine.modList or {}) do
			if mod.name == "MovementSpeed" and mod.type == "INC" and not mod[1] then speed = speed + mod.value end
		end
	end)
	return speed
end

-- Lugares vazios que a pessoa pode encher. Lutar de maos vazias so conta como escolha se algo na build pede.
local function emptyPlaces(build)
	local slots, runes = {}, {}
	local function wornIn(slotName) return build.itemsTab.items[build.itemsTab.slots[slotName].selItemId] end
	local modDB = build.calcsTab.mainEnv.modDB
	local bareHands = modDB.conditions["HollowPalm"] or modDB:Flag(nil, "CanAttackAsOneHandMaceUnarmed")
	for _, slotName in ipairs(pieceSlots(build)) do
		if slotInUse(build, slotName) then
			local item = wornIn(slotName)
			local isMain, isOff = slotName:find("^Weapon 1") ~= nil, slotName:find("^Weapon 2") ~= nil
			local main = isOff and wornIn((slotName:gsub("Weapon 2", "Weapon 1")))
			local kind = main and data.weaponTypeInfo[main.type]
			local takesTwo = kind and (kind.oneHand or main.type == "Bow")
			if not item and not (isMain and bareHands) and (not isOff or takesTwo) then slots[#slots + 1] = slotName end
			local count = 0
			for index, open in ipairs(item and openSockets(build, item) or {}) do
				if open and (item.runes[index] or "None") == "None" then count = count + 1 end
			end
			if count > 0 then runes[#runes + 1] = { slot = slotName, count = count } end
		end
	end
	for _, slotName in ipairs({ "Flask 1", "Flask 2" }) do
		if not wornIn(slotName) then slots[#slots + 1] = slotName end
	end
	return slots, runes
end

-- As recompensas fixas da campanha. Um arquivo feito a mao costuma vir sem nenhuma marcada, e o jogo as da a quem terminou os atos.
-- As que pedem escolha ficam de fora da soma: nao da para saber qual a pessoa pegou.
local function campaignRewards(build)
	local rewards = { anyTaken = false, spirit = 0, fire = 0, cold = 0, lightning = 0 }
	local stats = { Spirit = "spirit", FireResist = "fire", ColdResist = "cold", LightningResist = "lightning" }
	for _, node in pairs(build.spec.nodes) do
		if node.isQuestReward and node.alloc then rewards.anyTaken = true end
		if node.isQuestReward and not node.alloc and not node.isMultipleChoiceVariant then
			for _, mod in ipairs(node.modList or {}) do
				for name, key in pairs(stats) do
					if mod.type == "BASE" and (mod.name == name or key ~= "spirit" and mod.name == "ElementalResist") then rewards[key] = rewards[key] + mod.value end
				end
			end
		end
	end
	return rewards
end

-- A peca ou a gema que mais pede o atributo: a tela leva a pessoa ate ela.
local function askedBy(from)
	if type(from) ~= "table" then return nil end
	if from.source == "Item" and type(from.sourceSlot) == "string" then return { slot = from.sourceSlot } end
	local gem = from.source == "Gem" and from.sourceGem
	return type(gem) == "table" and type(gem.nameSpec) == "string" and { gem = gem.nameSpec } or nil
end

-- O primeiro nivel de personagem que usa a gema no menor nivel dela.
local function usableFrom(gem)
	local levels = gem.gemData.grantedEffect.levels
	local first = levels[math.max(1, gem.gemData.Tier or gem.gemData.tier or 1)] or levels[1]
	return first and first.levelRequirement or 0
end

-- Quanto Spirit tudo junto pede, e quanto cada skill guarda.
local function spiritUse(build)
	local out, skills = build.calcsTab.mainOutput, {}
	for _, skill in ipairs(build.calcsTab.mainEnv.player.activeSkillList) do
		local spirit = numOrNil(skill.skillData.SpiritReservedBase)
		local source = skill.activeEffect.srcInstance
		if spirit and spirit > 0 then
			skills[#skills + 1] = {
				name = source and source.nameSpec or skill.activeEffect.grantedEffect.name, spirit = spirit,
				from = source and source.gemData and source.gemData.grantedEffect and usableFrom(source) or 0,
				gem = source ~= nil and source.gemData ~= nil and not source.fromItem and not source.fromTree,
			}
		end
	end
	local has = numOrNil(out.Spirit) or 0
	return { asked = has - (numOrNil(out.SpiritUnreserved) or 0), has = has, skills = skills }
end

-- O que a build tem hoje, sem julgar: quem decide o que falta e o app.
function api_check_up()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local out, level = build.calcsTab.mainOutput, build.characterLevel or 1
		local places, runes = emptyPlaces(build)
		-- Um lugar com uma peca que o PoB nao conhece nao esta vazio.
		local slots, unknownPlaces, isUnknown = {}, {}, {}
		for _, piece in ipairs(unrecognised(build).pieces) do
			unknownPlaces[#unknownPlaces + 1], isUnknown[piece.place] = piece.place, true
		end
		for _, place in ipairs(places) do
			if not isUnknown[place] then slots[#slots + 1] = place end
		end
		local resistances = {}
		for _, element in ipairs({ "Fire", "Cold", "Lightning", "Chaos" }) do
			local one = resistBlock(out, element)
			resistances[element:lower()] = { now = one.value, cap = one.max }
		end
		local attributes = {}
		for _, name in ipairs({ "Str", "Dex", "Int" }) do
			attributes[name:lower()] = { now = numOrNil(out[name]), need = numOrNil(out["Req" .. name]), by = askedBy(out["Req" .. name .. "Item"]) }
		end
		local boots, worn = build.itemsTab.items[build.itemsTab.slots["Boots"].selItemId], nil
		if boots and boots.base then
			local best, common = bootSpeeds(boots, level)
			worn = { name = pieceName(boots), unique = boots.rarity == "UNIQUE", now = ownSpeed(boots), best = best, common = common }
		end
		local charms, thaws = 0, (numOrNil(out.FreezeAvoidChance) or 0) >= 100
		for index = 1, 6 do
			local slot = build.itemsTab.slots["Charm " .. index]
			local charm = slot and build.itemsTab.items[slot.selItemId]
			if charm and charm.base then
				charms = charms + 1
				-- O PoB guarda mais charms do que o cinto segura: so os primeiros funcionam.
				thaws = thaws or charms <= (numOrNil(out.CharmLimit) or 0) and (charm.base.implicit or ""):find("Frozen") ~= nil
			end
		end
		local penalty = -(numOrNil(build.configTab.input.resistancePenalty) or -60)
		return {
			ok = true, level = level, resistances = resistances, resistancePenalty = penalty, campaign = penalty < 60 or level < build.acts[build.maxActs].level, rewards = campaignRewards(build), attributes = attributes, emptySlots = slots, unknownPlaces = unknownPlaces, emptyRunes = runes, boots = worn,
			chaosImmune = out.ChaosInoculation == true, spiritLeft = numOrNil(out.SpiritUnreserved), spirit = spiritUse(build),
			charms = { worn = charms, limit = numOrNil(out.CharmLimit) }, thaws = thaws,
			mana = {
				pool = numOrNil(out.ManaUnreserved), spent = numOrNil(out.ManaPerSecondCost),
				back = (numOrNil(out.ManaRegenRecovery) or 0) + (numOrNil(out.ManaLeechGainRate) or 0) + (numOrNil(out.ManaOnHitRate) or 0),
			},
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- O que o conjunto escolhido pede, nivel a nivel, e o que a build tem para isso. Quem decide o que falta e o app.
function api_asks()
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local out, env = build.calcsTab.mainOutput, build.calcsTab.mainEnv
		local colors = { "str", "dex", "int" }
		local gems, supports, seen = {}, {}, {}
		for _, group in ipairs(build.skillsTab.socketGroupList) do
			for _, gem in ipairs(group.enabled and not group.source and group.gemList or {}) do
				if gem.enabled and gem.gemData and gem.gemData.grantedEffect then
					local effect = gem.gemData.grantedEffect
					if effect.support then
						supports[#supports + 1] = { name = gem.nameSpec, from = usableFrom(gem), color = colors[effect.color] }
					elseif not seen[gem.nameSpec] then
						seen[gem.nameSpec] = true
						local steps, first = {}, usableFrom(gem)
						for level = 1, gem.level or 1 do
							local one = effect.levels[level]
							local need = one and one.levelRequirement or 0
							if one and need >= first then
								local step = { from = need }
								for name, key in pairs({ reqStr = "str", reqDex = "dex", reqInt = "int" }) do
									step[key] = calcLib.getGemStatRequirement(need, gem.gemData[name] or 0, false)
								end
								steps[#steps + 1] = step
							end
						end
						gems[#gems + 1] = { name = gem.nameSpec, from = first, steps = steps }
					end
				end
			end
		end
		local pieces = {}
		for _, slotName in ipairs(pieceSlots(build)) do
			local item = slotInUse(build, slotName) and build.itemsTab.items[build.itemsTab.slots[slotName].selItemId]
			local need = item and item.requirements
			if need then
				pieces[#pieces + 1] = { slot = slotName, from = need.level or 0, str = need.strMod or 0, dex = need.dexMod or 0, int = need.intMod or 0 }
			end
		end
		-- Os pontos da arvore que dao atributo: os que a pessoa ainda nao pegou tambem resolvem.
		local points = {}
		for id, node in pairs(build.spec.allocNodes) do
			local gives
			for _, mod in ipairs(not node.ascendancyName and node.modList or {}) do
				for name, key in pairs({ Str = "str", Dex = "dex", Int = "int" }) do
					if mod.type == "BASE" and mod.name == name and not mod[1] then
						gives = gives or { id = id }
						gives[key] = (gives[key] or 0) + mod.value
					end
				end
			end
			if gives then points[#points + 1] = gives end
		end
		local isPlain = (numOrNil(out.GlobalGemAttributeRequirements) or 1) == 1 and (numOrNil(out.GlobalItemAttributeRequirements) or 1) == 1
			and (numOrNil(out.GlobalWeaponAttributeRequirements) or 1) == 1
		for _, flag in ipairs({ "IgnoreAttributeRequirements", "IgnoreMainHandStrRequirement", "StrengthSatisfiesMeleeWeaponsAndSkills", "GemAttributeRequirementsSatisfiedByHighestAttribute" }) do
			isPlain = isPlain and not env.modDB:Flag(nil, flag)
		end
		return {
			ok = true, level = build.characterLevel or 1, gems = gems, supports = supports, pieces = pieces, points = points,
			-- Uns itens e pontos mudam a conta dos requisitos: sem saber o quanto, o app nao afirma nada.
			plain = isPlain,
			has = { str = numOrNil(out.Str) or 0, dex = numOrNil(out.Dex) or 0, int = numOrNil(out.Int) or 0, spirit = numOrNil(out.Spirit) or 0 },
			spirit = spiritUse(build), rewards = campaignRewards(build),
		}
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Regras de conta, e nao algo que acontece na luta.
local NOT_FIGHT = { ignoreJewelLimits = true, enemyMaxResist = true }

local function fightAssumptions(build)
	local tab, found = build.configTab, {}
	local input = tab.configSets[tab.activeConfigSetId].input
	for _, option in ipairs(LoadModule("Modules/ConfigOptions")) do
		local control = option.var and tab.varControls[option.var]
		local shown = control and control.shown
		if type(shown) == "function" then shown = shown() end
		if control and shown ~= false and not NOT_FIGHT[option.var] then
			if option.type == "check" then
				local on = input[option.var] == true
				found[#found + 1] = { var = option.var, now = on, to = not on }
			elseif option.var == "enemyIsBoss" then
				for _, choice in ipairs(option.list) do
					if choice.val ~= input[option.var] then found[#found + 1] = { var = option.var, now = input[option.var], to = choice.val } end
				end
			end
		end
	end
	return found
end

-- Quanto os numeros dependem do que a pessoa marcou, e do que ela nao marcou. Nada fica mudado.
function api_assumption_values(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts, startedAt = dkjson.decode(jsonPayload) or {}, GetTime()
		local tab = build.configTab
		local input = tab.configSets[tab.activeConfigSetId].input
		-- O calculo guardado do PoB so ve a configuracao nova depois de refeito.
		local function remade()
			tab:BuildModList()
			wipeGlobalCache()
			build.calcsTab:BuildOutput()
		end
		local function read()
			local measure, measured = treeMeter(build)
			return measure(), measured
		end
		local now, measured = read()
		local list, values = fightAssumptions(build), {}
		local cursor, first = math.max(1, math.floor(tonumber(opts.cursor) or 1)), true
		local done, err = pcall(function()
			while list[cursor] and (first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
				local one = list[cursor]
				local was = input[one.var]
				input[one.var] = one.to or nil
				local fine, new = pcall(function() remade() return (read()) end)
				input[one.var] = was
				if not fine then error(new, 0) end
				local gain = compared(new, now)
				if changesAnything(gain) then
					values[#values + 1] = { var = one.var, now = one.now, to = one.to, gain = gain, worse = worsened(new, now), lacks = lacks(new, now) }
				end
				cursor, first = cursor + 1, false
			end
		end)
		remade()
		if not done then error(err, 0) end
		return { ok = true, measured = measured, minion = now.minion, enemy = input.enemyIsBoss, assumptions = values, nextCursor = list[cursor] and cursor or nil }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

-- Quanto um frasco de vida ou mana devolve em um uso, com os bonus da build, pela conta da janela de itens do PoB.
local function flaskRecovery(build, item, kind)
	local flask, modDB, output = item.flaskData, build.calcsTab.mainEnv.modDB, build.calcsTab.mainOutput
	local own = flask[kind:lower() .. "Base"]
	if not own then return nil end
	local function inc(name) return 1 + modDB:Sum("INC", nil, name) / 100 end
	local effect = 1 + modDB:Sum("INC", { actor = "player" }, "FlaskEffect") / 100
	local instant = math.min(100, flask.instantPerc + modDB:Sum("BASE", nil, "FlaskInstantRecovery", kind .. "FlaskInstantRecovery")) / 100
	local total = own * inc("Flask" .. kind .. "Recovery") * modDB:More(nil, "Flask" .. kind .. "Recovery") * effect
	local slow = total * (1 - instant) * inc("FlaskDuration") * (output[kind .. "RecoveryRateMod"] or 1)
	local seconds = flask.duration * inc("FlaskDuration") / inc("FlaskRecoveryRate") / inc("Flask" .. kind .. "RecoveryRate")
	return { kind = kind:lower(), amount = total * instant + slow, instant = total * instant, seconds = slow > 0 and seconds or 0 }
end

-- Os lugares de frasco e de charm que a build usa.
local function flaskSlots(build)
	local slots = { "Flask 1", "Flask 2" }
	for index = 1, build.calcsTab.mainOutput.CharmLimit or 0 do slots[#slots + 1] = "Charm " .. index end
	local list = {}
	for _, name in ipairs(slots) do if build.itemsTab.slots[name] then list[#list + 1] = name end end
	return list
end

-- O frasco mais forte de cada tipo e todos os charms que o nivel da pessoa permite, sem mods.
local function plainFlasks(build)
	local best, list = {}, {}
	for _, base in pairs(data.itemBases) do
		local level = base.req and base.req.level or 0
		if (base.flask or base.charm) and level <= (build.characterLevel or 1) and not base.hidden then
			local other = best[base.subType]
			if base.charm then
				list[#list + 1] = base
			elseif not other or level > (other.req.level or 0) then
				best[base.subType] = base
			end
		end
	end
	for _, base in pairs(best) do list[#list + 1] = base end
	table.sort(list, function(a, b) return a.name < b.name end)
	return list
end

-- O que cada frasco e cada charm muda enquanto dura, sobre o lugar vazio. So vale nesses segundos: nunca entra num plano.
function api_flask_values(jsonPayload)
	local ok, res = pcall(function()
		local build = assert(state.build, "build nao carregada")
		local opts, startedAt = dkjson.decode(jsonPayload) or {}, GetTime()
		local tab, probes, equipped = build.itemsTab, {}, {}
		local slots = flaskSlots(build)
		for _, slotName in ipairs(slots) do
			local worn = tab.items[tab.slots[slotName].selItemId]
			if worn then
				equipped[worn.baseName] = true
				probes[#probes + 1] = { slot = slotName, item = worn, from = "worn" }
			end
		end
		local function offer(item, from, candidate)
			local done = {}
			for _, slotName in ipairs(slots) do
				-- Um charm vale o mesmo em qualquer lugar de charm.
				if not done[item.type] and tab:IsItemValidForSlot(item, slotName) then
					done[item.type] = true
					item.id = TEST_ITEM_ID - #probes - 1
					probes[#probes + 1] = { slot = slotName, item = item, from = from, candidate = candidate }
				end
			end
		end
		for index, raw in ipairs(opts.pieces or {}) do
			local item = readPiece(raw)
			if item and (item.requirements.level or 0) <= (build.characterLevel or 1) then offer(item, "pasted", index) end
		end
		for _, base in ipairs(plainFlasks(build)) do
			local item = not equipped[base.name] and readPiece("Rarity: NORMAL\n" .. base.name .. "\nImplicits: " .. (base.implicit and "1\n" .. base.implicit or "0"))
			if item then offer(item, "plain") end
		end

		local measure, measured = treeMeter(build)
		local function with(slotName, item)
			local slot = tab.slots[slotName]
			local was, active, before = slot.selItemId, slot.active, item and tab.items[item.id]
			slot.selItemId, slot.active = item and item.id or 0, item ~= nil
			if item then tab.items[item.id] = item end
			local fine, read = pcall(measure, nil, nil, true)
			slot.selItemId, slot.active = was, active
			if item then tab.items[item.id] = before end
			if not fine then error(read, 0) end
			return read
		end
		local empty, values = {}, {}
		local cursor, first = math.max(1, math.floor(tonumber(opts.cursor) or 1)), true
		while probes[cursor] and (first or GetTime() - startedAt < MOD_SCAN_BUDGET_MS) do
			local one = probes[cursor]
			local item = one.item
			empty[one.slot] = empty[one.slot] or with(one.slot, nil)
			local on = with(one.slot, item)
			local unread = {}
			for _, line in ipairs(unreadLines(item)) do if line ~= item.base.implicit then unread[#unread + 1] = line end end
			local use, buff, recovery = item.flaskData or item.charmData, (item.base.flask or item.base.charm).buff, {}
			for _, kind in ipairs(item.flaskData and { "Life", "Mana" } or {}) do recovery[#recovery + 1] = flaskRecovery(build, item, kind) end
			values[#values + 1] = {
				slot = one.slot, from = one.from, candidate = one.candidate, name = pieceName(item), kind = item.type:lower(),
				trigger = item.base.implicit, buffs = buff, unread = unread, recovery = recovery,
				seconds = use.duration, uses = use.chargesUsed > 0 and math.floor(use.chargesMax / use.chargesUsed) or nil,
				active = one.from == "worn" and tab.slots[one.slot].active == true, gain = compared(on, empty[one.slot]), worse = worsened(on, empty[one.slot]),
			}
			cursor, first = cursor + 1, false
		end
		return { ok = true, measured = measured, values = values, nextCursor = probes[cursor] and cursor or nil }
	end)
	return toJson(ok and res or { ok = false, error = tostring(res) })
end

function api_sandbox_check()
	local checks = {}
	checks.osExecuteBlocked = not pcall(os.execute, "echo pwn")
	checks.ioPopenBlocked = not pcall(io.popen, "echo pwn")
	checks.lcurlBlocked = (require("lcurl") == nil)
	checks.socketBlocked = (require("socket") == nil)
	checks.ffiBlocked = (require("ffi") == nil)
	checks.debugBlocked = (require("debug") == nil)
	local fRead = io.open("C:/Windows/win.ini", "r")
	if fRead then fRead:close() end
	checks.outsideReadBlocked = (fRead == nil)
	local fWrite = io.open(POB_SRC .. "/__pwn_test.txt", "w")
	if fWrite then fWrite:close() end
	checks.writeBlocked = (fWrite == nil)
	return toJson({ ok = true, checks = checks, securityCounters = securityCounters })
end

function api_fault_hang()
	if os.getenv("POB_ALLOW_FAULT_INJECTION") ~= "1" then
		return toJson({ ok = false, error = "fault injection disabled" })
	end
	local x = 0
	while true do x = x + 1 end
end
