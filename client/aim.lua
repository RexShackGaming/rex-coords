local ENTITY_TYPES = { [1] = 'ped', [2] = 'vehicle', [3] = 'object' }
local INPUT_GRACE = 300 -- ms, so the click that started aim mode does not confirm it

local function rotToDir(rot)
    local rx, rz = math.rad(rot.x), math.rad(rot.z)
    local c = math.abs(math.cos(rx))
    return vector3(-math.sin(rz) * c, math.cos(rz) * c, math.sin(rx))
end

-- Camera ray that looks through the player and their mount or vehicle
local function cameraRay(ped)
    local from = GetGameplayCamCoord()
    local dir = rotToDir(GetGameplayCamRot(2))
    local dest = from + dir * (tonumber(Config.AimDistance) or 50.0)
    local ride = 0
    if IsPedOnMount(ped) then
        ride = GetMount(ped)
    elseif IsPedInAnyVehicle(ped, false) then
        ride = GetVehiclePedIsIn(ped, false)
    end

    local ignore = ped
    for _ = 1, 4 do
        local ray = StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, dest.x, dest.y, dest.z, -1, ignore, 7)
        local _, hit, coords, _, entity = GetShapeTestResult(ray)
        if hit ~= 1 then return nil end
        if not entity or entity == 0 or (entity ~= ped and entity ~= ride) then return coords, entity end
        from, ignore = coords + dir * 0.05, entity
    end
end

local function entityInfo(entity)
    if not entity or entity == 0 or not DoesEntityExist(entity) then return nil end
    local kind = ENTITY_TYPES[GetEntityType(entity)]
    if not kind then return nil end -- static map geometry

    local c = GetEntityCoords(entity)
    local rot = GetEntityRotation(entity, 2)
    local model = GetEntityModel(entity)
    return {
        type = kind,
        hash = ('0x%08X'):format(model & 0xFFFFFFFF),
        hashSigned = tostring(model),
        x = c.x, y = c.y, z = c.z, h = GetEntityHeading(entity),
        rx = rot.x, ry = rot.y, rz = rot.z,
        groundZ = Coords.GroundZ(c.x, c.y, c.z + 0.5),
        networked = NetworkGetEntityIsNetworked(entity) and true or false,
    }
end

local function drawCross(p)
    local s = 0.15
    DrawLine(p.x - s, p.y, p.z, p.x + s, p.y, p.z, 255, 255, 255, 255)
    DrawLine(p.x, p.y - s, p.z, p.x, p.y + s, p.z, 255, 255, 255, 255)
    DrawLine(p.x, p.y, p.z, p.x, p.y, p.z + s * 3, 111, 191, 115, 255)
end

local function startAim()
    local token = Coords.Release('aim')
    CreateThread(function()
        local readyAt = GetGameTimer() + INPUT_GRACE
        local nextHud = 0
        local controls = Config.AimControls

        while Coords.token == token do
            Wait(0)
            if Coords.token ~= token then break end

            local ped = PlayerPedId()
            DisablePlayerFiring(PlayerId(), true)
            DisableControlAction(0, controls.confirm, true)
            DisableControlAction(0, controls.cancel, true)

            local point, entity = cameraRay(ped)
            if point then drawCross(point) end

            if GetGameTimer() >= nextHud then
                nextHud = GetGameTimer() + 150
                local info = point and entityInfo(entity)
                SendNUIMessage({
                    action = 'aimhud',
                    point = point and { x = point.x, y = point.y, z = point.z } or nil,
                    entity = info and { type = info.type, hash = info.hash } or nil,
                    decimals = Coords.Decimals(),
                })
            end

            if GetGameTimer() >= readyAt then
                if IsDisabledControlJustPressed(0, controls.cancel) then
                    Coords.ShowPanel()
                elseif point and IsDisabledControlJustPressed(0, controls.confirm) then
                    local rot = GetEntityRotation(ped, 2)
                    SendNUIMessage({
                        action = 'aimresult',
                        data = {
                            x = point.x, y = point.y, z = point.z, h = GetEntityHeading(ped),
                            groundZ = Coords.GroundZ(point.x, point.y, point.z + 0.5),
                            rx = 0.0, ry = 0.0, rz = rot.z,
                            entity = entityInfo(entity),
                            decimals = Coords.Decimals(),
                        },
                    })
                    Coords.ShowPanel()
                end
            end
        end
    end)
end

RegisterNUICallback('aim', function(_, cb)
    cb('ok')
    if Coords.mode == 'panel' then startAim() end
end)
