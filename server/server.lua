local RSGCore = exports['rsg-core']:GetCoreObject()
local lastTeleport = {}

local function canTeleport(src)
    return Config.Teleport.Enabled and RSGCore.Functions.HasPermission(src, Config.Teleport.Permission) and true or false
end

local function notify(src, key, kind)
    TriggerClientEvent('RSGCore:Client:Notify', src, {
        title = locale('cl_title'), description = locale(key), type = kind, duration = 4000,
    })
end

RSGCore.Commands.Add(Config.Command, locale('sv_command_help'), { { name = 'format', help = locale('sv_command_arg') } }, false, function(source, args)
    if source == 0 then return end -- needs an in-game player, not the server console
    if args[1] then
        TriggerClientEvent('rex-coords:client:quick', source, args[1]:lower())
    else
        TriggerClientEvent('rex-coords:client:open', source, canTeleport(source))
    end
end, Config.Permission)

-- finite number within [min, max] (NaN fails both comparisons)
local function inRange(n, min, max)
    return type(n) == 'number' and n >= min and n <= max
end

RegisterNetEvent('rex-coords:server:teleport', function(x, y, z, h)
    local src = source
    local Player = RSGCore.Functions.GetPlayer(src)
    if not Player then return end

    local cfg = Config.Teleport
    if not canTeleport(src) then
        print(('^3[rex-coords] %s (id %s) tried to teleport without permission^7'):format(GetPlayerName(src) or 'unknown', src))
        return notify(src, 'sv_tp_denied', 'error')
    end

    if not (inRange(x, -cfg.MaxXY, cfg.MaxXY) and inRange(y, -cfg.MaxXY, cfg.MaxXY) and inRange(z, cfg.MinZ, cfg.MaxZ)) then
        return notify(src, 'sv_tp_invalid', 'error')
    end
    if h ~= nil and not inRange(h, -360.0, 360.0) then h = nil end

    local now = os.time()
    if lastTeleport[src] and now - lastTeleport[src] < cfg.Cooldown then
        return notify(src, 'sv_tp_cooldown', 'error')
    end
    lastTeleport[src] = now

    TriggerClientEvent('rex-coords:client:teleport', src, x + 0.0, y + 0.0, z + 0.0, h and h + 0.0 or nil)
    TriggerEvent('rsg-log:server:CreateLog', cfg.LogChannel, 'rex-coords teleport', 'blue',
        ('**%s** (%s) teleported to %.2f, %.2f, %.2f'):format(GetPlayerName(src) or 'unknown', Player.PlayerData.citizenid, x, y, z))
    notify(src, 'sv_tp_done', 'success')
end)

AddEventHandler('playerDropped', function()
    lastTeleport[source] = nil
end)
