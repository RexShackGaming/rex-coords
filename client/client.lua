local RSGCore = exports['rsg-core']:GetCoreObject()

-- shared with client/aim.lua and client/teleport.lua
Coords = {
    mode = 'closed', -- closed | panel | live | aim
    token = 0,       -- changes on every mode change so old loops stop
}

local uiLocale
local canTeleport = false
local keyMapped = false

local UI_KEYS = {
    'cl_title', 'cl_subtitle', 'cl_hint', 'cl_refresh', 'cl_close',
    'cl_copied', 'cl_copy_failed', 'cl_refreshed', 'cl_refresh_failed', 'cl_position_updated',
    'cl_unavailable', 'cl_lbl_xyz', 'cl_lbl_xyzh', 'cl_lbl_ground', 'cl_lbl_table',
    'cl_lbl_heading', 'cl_lbl_rotation', 'cl_badge_raw', 'cl_badge_float', 'cl_badge_custom',
    'cl_tab_position', 'cl_tab_saved', 'cl_btn_live', 'cl_btn_aim', 'cl_btn_save', 'cl_btn_zoffset',
    'cl_warn_mount', 'cl_warn_vehicle', 'cl_live_hint', 'cl_aim_title', 'cl_aim_hint', 'cl_aim_none',
    'cl_source_aim', 'cl_use_hit', 'cl_use_origin', 'cl_back_self', 'cl_ent_ped', 'cl_ent_vehicle',
    'cl_ent_object', 'cl_ent_model', 'cl_ent_position', 'cl_ent_rotation', 'cl_ent_heading',
    'cl_ent_networked', 'cl_ent_local', 'cl_name_placeholder', 'cl_confirm', 'cl_cancel',
    'cl_saved_empty', 'cl_copy_all', 'cl_clear_all', 'cl_clear_confirm', 'cl_delete',
    'cl_point_saved', 'cl_points_full', 'cl_save_failed', 'cl_tp_placeholder', 'cl_tp_button',
    'cl_tp_invalid', 'cl_unknown_format',
}

local function getLocale()
    if not uiLocale then
        uiLocale = {}
        for _, key in ipairs(UI_KEYS) do uiLocale[key] = locale(key) end
    end
    return uiLocale
end

local function getSettings()
    return {
        formats = Config.CustomFormats,
        zOffset = tonumber(Config.ZOffset) or 0.0,
        maxPoints = Config.MaxSavedPoints,
        liveKey = Config.LiveKey,
        canTeleport = canTeleport,
    }
end

function Coords.Decimals()
    return math.max(0, math.min(6, math.floor(tonumber(Config.Decimals) or 2)))
end

function Coords.GroundZ(x, y, z)
    local found, groundZ = GetGroundZFor_3dCoord(x, y, z, false)
    if found then return groundZ end
end

local function getData()
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    local rot = GetEntityRotation(ped, 2)
    local riding
    if IsPedOnMount(ped) then
        riding = 'mount'
    elseif IsPedInAnyVehicle(ped, false) then
        riding = 'vehicle'
    end
    return {
        x = c.x, y = c.y, z = c.z, h = GetEntityHeading(ped),
        groundZ = Coords.GroundZ(c.x, c.y, c.z),
        rx = rot.x, ry = rot.y, rz = rot.z,
        riding = riding,
        decimals = Coords.Decimals(),
    }
end

-------------------------------------------------
-- focus (keeps push-to-talk working while the window is open)
-------------------------------------------------
local hasFocus = false

local function applyNuiFocus(enable)
    hasFocus = enable
    if enable then
        SetNuiFocus(true, true)
        if Config.AllowPushToTalkWhileOpen then SetNuiFocusKeepInput(true) end
    else
        SetNuiFocusKeepInput(false)
        SetNuiFocus(false, false)
    end
end

CreateThread(function()
    while true do
        if hasFocus and Config.AllowPushToTalkWhileOpen then
            Wait(0)
            DisableAllControlActions(0)
            DisableAllControlActions(1)
            DisableAllControlActions(2)
            for _, control in ipairs(Config.PushToTalkControls or {}) do
                EnableControlAction(0, control, true)
                EnableControlAction(1, control, true)
                EnableControlAction(2, control, true)
            end
        else
            Wait(250)
        end
    end
end)

-------------------------------------------------
-- modes
-------------------------------------------------
local function setMode(mode)
    Coords.mode = mode
    Coords.token = Coords.token + 1
    return Coords.token
end

function Coords.ShowPanel()
    if Coords.mode == 'closed' then return end
    setMode('panel')
    applyNuiFocus(true)
    SendNUIMessage({ action = 'mode', mode = 'panel' })
end

-- release the mouse but keep the tool running (live and aim modes)
function Coords.Release(mode)
    local token = setMode(mode)
    applyNuiFocus(false)
    SendNUIMessage({ action = 'mode', mode = mode })
    return token
end

function Coords.Close()
    if Coords.mode == 'closed' then return end
    local focused = hasFocus
    setMode('closed')
    if focused then applyNuiFocus(false) end
    SendNUIMessage({ action = 'close' })
end

local function returnFromLive()
    if Coords.mode == 'live' then Coords.ShowPanel() end
end

if Config.UseKeyMapping and RSGCore.Functions.RegisterKey then
    keyMapped = RSGCore.Functions.RegisterKey('rexcoords_live', locale('key_live'), Config.LiveKey, returnFromLive, nil, {
        canTrigger = function() return Coords.mode == 'live' and not IsPauseMenuActive() end,
    })
end

local function startLive()
    local token = Coords.Release('live')
    local interval = math.max(50, tonumber(Config.LiveInterval) or 200)
    CreateThread(function()
        local nextUpdate = 0
        local control = not keyMapped and (RSGCore.Shared.Keybinds[Config.LiveKey] or RSGCore.Shared.Keybinds['F6'])
        while Coords.token == token do
            if GetGameTimer() >= nextUpdate then
                nextUpdate = GetGameTimer() + interval
                SendNUIMessage({ action = 'update', data = getData() })
            end
            if control then
                Wait(0)
                if Coords.token == token and IsControlJustPressed(0, control) then returnFromLive() end
            else
                Wait(interval)
            end
        end
    end)
end

-------------------------------------------------
-- events and NUI callbacks
-------------------------------------------------
-- Only shows the local player's own data. Teleport is checked again on the server.
RegisterNetEvent('rex-coords:client:open', function(allowTeleport)
    canTeleport = allowTeleport == true
    setMode('panel')
    applyNuiFocus(true)
    SendNUIMessage({ action = 'open', data = getData(), locale = getLocale(), settings = getSettings() })
end)

RegisterNetEvent('rex-coords:client:quick', function(format)
    SendNUIMessage({ action = 'quick', format = format, data = getData(), locale = getLocale(), settings = getSettings() })
end)

RegisterNetEvent('RSGCore:Client:OnPlayerUnload', Coords.Close)

RegisterNUICallback('refresh', function(_, cb)
    cb(getData())
end)

RegisterNUICallback('live', function(_, cb)
    cb('ok')
    if Coords.mode == 'panel' then startLive() end
end)

RegisterNUICallback('close', function(_, cb)
    Coords.Close()
    cb('ok')
end)

AddEventHandler('onResourceStop', function(res)
    if res == GetCurrentResourceName() then Coords.Close() end
end)
