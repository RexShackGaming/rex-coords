local COLLISION_TIMEOUT = 5000
local PED_HEIGHT = 1.0 -- distance from the ground to a standing ped's coords
local teleporting = false

RegisterNUICallback('teleport', function(data, cb)
    cb('ok')
    if Coords.mode ~= 'panel' or type(data) ~= 'table' then return end
    local x, y, z, h = tonumber(data.x), tonumber(data.y), tonumber(data.z), tonumber(data.h)
    if not (x and y and z) then return end
    Coords.Close()
    TriggerServerEvent('rex-coords:server:teleport', x, y, z, h)
end)

-- sent by the server after its permission and range checks
RegisterNetEvent('rex-coords:client:teleport', function(x, y, z, h)
    if teleporting then return end
    teleporting = true

    local ped = PlayerPedId()
    local entity = ped
    if IsPedOnMount(ped) then
        entity = GetMount(ped)
    elseif IsPedInAnyVehicle(ped, false) then
        local vehicle = GetVehiclePedIsIn(ped, false)
        if GetPedInVehicleSeat(vehicle, -1) == ped then entity = vehicle end
    end

    FreezeEntityPosition(entity, true)
    SetEntityCoordsNoOffset(entity, x, y, z, false, false, false)

    local timeout = GetGameTimer() + COLLISION_TIMEOUT
    repeat
        RequestCollisionAtCoord(x, y, z)
        Wait(50)
    until HasCollisionLoadedAroundEntity(entity) or GetGameTimer() > timeout

    -- coords copied at ground level (or with the height offset) would leave you stuck in the floor
    local groundZ = Coords.GroundZ(x, y, z + 1.5)
    if groundZ and z < groundZ + PED_HEIGHT then
        SetEntityCoordsNoOffset(entity, x, y, groundZ + PED_HEIGHT, false, false, false)
    end
    if h then SetEntityHeading(entity, h) end

    FreezeEntityPosition(entity, false)
    teleporting = false
end)
