-- poe2: original MIT-licensed RFC 4648 Base64 codec replacing PoB's LGPL2 base64.lua.
local ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local floor = math.floor
local byte = string.byte
local char = string.char
local sub = string.sub
local concat = table.concat

local ENCODE = {}
local DECODE = {}
for i = 1, 64 do
	local ch = sub(ALPHABET, i, i)
	ENCODE[i - 1] = ch
	DECODE[byte(ch)] = i - 1
end

local base64 = {}

function base64.encode(input)
	if type(input) ~= "string" or #input == 0 then
		return ""
	end
	local out = {}
	local n = 0
	local len = #input
	local i = 1
	while i <= len do
		local a = byte(input, i)
		local b = byte(input, i + 1)
		local c = byte(input, i + 2)
		local triple = a * 65536 + (b or 0) * 256 + (c or 0)
		local c1 = floor(triple / 262144) % 64
		local c2 = floor(triple / 4096) % 64
		local c3 = floor(triple / 64) % 64
		local c4 = triple % 64
		n = n + 1
		out[n] = ENCODE[c1]
		n = n + 1
		out[n] = ENCODE[c2]
		n = n + 1
		out[n] = b and ENCODE[c3] or "="
		n = n + 1
		out[n] = c and ENCODE[c4] or "="
		i = i + 3
	end
	return concat(out)
end

function base64.decode(input)
	if type(input) ~= "string" or #input == 0 then
		return ""
	end
	local vals = {}
	local count = 0
	for i = 1, #input do
		local v = DECODE[byte(input, i)]
		if v ~= nil then
			count = count + 1
			vals[count] = v
		end
	end
	local out = {}
	local n = 0
	local i = 1
	while i + 1 <= count do
		local v1 = vals[i]
		local v2 = vals[i + 1]
		local v3 = vals[i + 2]
		local v4 = vals[i + 3]
		local b1 = v1 * 4 + floor(v2 / 16)
		n = n + 1
		out[n] = char(b1 % 256)
		if v3 ~= nil then
			local b2 = (v2 % 16) * 16 + floor(v3 / 4)
			n = n + 1
			out[n] = char(b2 % 256)
			if v4 ~= nil then
				local b3 = (v3 % 4) * 64 + v4
				n = n + 1
				out[n] = char(b3 % 256)
			end
		end
		i = i + 4
	end
	return concat(out)
end

return base64
