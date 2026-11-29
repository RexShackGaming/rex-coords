local resourceName = GetCurrentResourceName()
local versionUrl = ('https://raw.githubusercontent.com/RexShackGaming/rex-versioncheckers/main/%s/version.txt'):format(resourceName)
local downloadUrl = ('https://github.com/RexShackGaming/%s'):format(resourceName)

local function log(color, message)
    print(('[%s] %s%s^7'):format(resourceName, color, message))
end

local function parseVersion(v)
    local major, minor, patch = v:match('^(%d+)%.(%d+)%.(%d+)$')
    if not major then return nil end
    return { tonumber(major), tonumber(minor), tonumber(patch) }
end

-- returns -1 if a is older than b, 1 if newer, 0 if equal
local function compare(a, b)
    for i = 1, 3 do
        if a[i] ~= b[i] then return a[i] < b[i] and -1 or 1 end
    end
    return 0
end

local current = GetResourceMetadata(resourceName, 'version', 0) or ''

PerformHttpRequest(versionUrl, function(status, body)
    if status ~= 200 or not body then
        return log('^3', ('Version check failed (HTTP %s).'):format(status))
    end

    local latest = body:match('^%s*(.-)%s*$')
    local c, l = parseVersion(current), parseVersion(latest)
    if not c or not l then
        return log('^3', 'Version check failed (invalid version format).')
    end

    local result = compare(c, l)
    if result == 0 then
        log('^2', 'You are running the latest version.')
    elseif result < 0 then
        log('^1', ('Outdated: %s -> %s. Download: %s'):format(current, latest, downloadUrl))
    else
        log('^3', ('Local version %s is newer than released %s.'):format(current, latest))
    end
end, 'GET')
