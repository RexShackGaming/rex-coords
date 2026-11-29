Config = {}
Config.Command    = 'coords' -- chat command. '/coords' opens the tool, '/coords v4' copies straight away
Config.Permission = 'admin'  -- rsg-core permission group required to use the command
Config.Decimals   = 2        -- decimal places on copied coords (0-6)

-- Live mode: the window stays on screen and updates while you move
Config.UseKeyMapping = true  -- true: rebindable key (rsg-core RegisterKey). false: poll the key while live
Config.LiveKey       = 'F6'  -- default key that gives the mouse back to the window
Config.LiveInterval  = 200   -- ms between live updates (minimum 50)

-- Aim mode: pick the point or object you are looking at
Config.AimDistance = 50.0
Config.AimControls = {
    confirm = 0x07CE1E61, -- left mouse
    cancel  = 0x156F7119, -- Backspace
}

-- Height offset: amount subtracted from your own Z when switched on in the window (for ped spawns)
Config.ZOffset = 1.0

-- Saved points are stored on each admin's own PC
Config.MaxSavedPoints = 100

-- Extra copy formats. id is also used for quick copy: /coords spawn
-- Tokens: {x} {y} {z} {h} {groundz} {rx} {ry} {rz} {model}
-- A row is disabled when a token it uses has no value ({model} needs an object picked with aim mode)
Config.CustomFormats = {
    { id = 'spawn', label = 'Spawn entry', template = '{ coords = vector4({x}, {y}, {z}, {h}) },' },
    { id = 'prop',  label = 'Prop entry',  template = '{ model = {model}, coords = vector3({x}, {y}, {z}), rotation = vector3({rx}, {ry}, {rz}) },' },
}

-- Teleport to pasted coordinates (checked on the server)
Config.Teleport = {
    Enabled    = true,
    Permission = 'admin',
    Cooldown   = 3,         -- seconds
    MaxXY      = 16000.0,   -- largest accepted |x| or |y|
    MinZ       = -500.0,
    MaxZ       = 3000.0,
    LogChannel = 'default', -- rsg-log channel
}

-- While the window has focus, block game controls but allow push-to-talk
Config.AllowPushToTalkWhileOpen = true
Config.PushToTalkControls = {
    0x4BC9DABB, -- INPUT_PUSH_TO_TALK
}
