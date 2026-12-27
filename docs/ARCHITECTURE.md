# Revenger — Architecture

Space battle simulator built with TypeScript + Vite. **Phaser** runs the gameplay world; **Pixi** renders a transparent HUD/FX overlay on top.

## Module diagram

```mermaid
flowchart TB
    subgraph Entry["Entry (src/main.ts)"]
        main["bootstrap()<br/>Phaser.Game + PixiOverlay<br/>POST_STEP → overlay.update"]
    end

    subgraph Config["config/"]
        gameConfig["gameConfig"]
        constants["constants"]
    end

    subgraph Core["core/"]
        EventBus["EventBus<br/>(only Phaser↔Pixi channel)"]
        Registry["Registry<br/>(shared state)"]
    end

    subgraph Phaser["Phaser layer (base canvas): gameplay, physics, input"]
        direction TB
        subgraph Scenes["scenes/"]
            Boot --> Preload --> MainMenu --> Battle
        end
        subgraph Entities["entities/"]
            Spaceship
            CrewMember
            SlidingDoor
            Bullet
        end
    end

    subgraph Pixi["Pixi layer (transparent canvas on top): HUD / FX"]
        PixiOverlay --> HudLayer
    end

    subgraph Domain["spaceship/ (pure logic, no rendering)"]
        blueprintTypes
        spaceshipBuilder
        crew
        crewState
        doors
        grid
        navigation
        attributes
        itemTable
        tileBody
        thrusters
    end

    subgraph Atlas["atlas/"]
        AtlasRegistry --> atlasUtils --> atlasTypes
    end

    subgraph Utils["utils/"]
        math
        asteroids
    end

    Assets[("public/assets<br/>atlas JSON + ships")]

    main --> gameConfig --> Scenes
    main --> PixiOverlay
    main --> Registry
    main -- "hud:* listeners" --> EventBus
    EventBus -- "hud:score / hull / attributes / ship / message" --> HudLayer
    Battle -- emit --> EventBus
    MainMenu --> EventBus
    MainMenu --> Registry
    Battle --> Registry

    Preload --> AtlasRegistry
    Preload --> spaceshipBuilder
    AtlasRegistry -.loads.-> Assets

    Battle --> Spaceship
    Battle --> Bullet
    Battle --> CrewMember
    Battle --> attributes
    Spaceship --> CrewMember
    Spaceship --> SlidingDoor
    Spaceship --> AtlasRegistry
    Spaceship --> grid
    Spaceship --> navigation
    Spaceship --> spaceshipBuilder
    Spaceship --> tileBody & thrusters

    CrewMember --> crew
    SlidingDoor --> doors
    spaceshipBuilder --> crew & crewState & doors & itemTable
    crew & doors & navigation & attributes & itemTable & crewState & tileBody & thrusters --> blueprintTypes

    HudLayer --> math
    asteroids --> constants
    Scenes -.-> constants
    Entities -.-> constants
```

## Key points

- **Option A architecture:** Phaser owns the game loop and the world. Pixi is a transparent HUD/FX overlay on top. It renders once per Phaser `POST_STEP`.
- **`EventBus`:** the only channel from gameplay to HUD (`hud:score`, `hud:hull`, `hud:attributes`, `hud:ship`, `hud:message`, `hud:clear-message`). `main.ts` wires these events to `overlay.hud`.
- **`spaceship/`:** pure, unit-tested logic with no rendering, rooted at `blueprintTypes`. `entities/` are the Phaser wrappers around it.
- **Physics (Matter.js):** the ship is one compound body with a part per platform tile (issue #14); asteroids and bullets are sensors, so collisions only report hits (`collisionstart` is queued and handled in `update`). The part label (`tile:<index>`) tells which tile was hit. Thruster forces (issue #15) are added in `beforeupdate` because Matter clears forces after every step.
- **`PreloadScene`:** loads the atlases through `AtlasRegistry` and builds the ship blueprint with `spaceshipBuilder` before `MainMenu` and `Battle` run.
