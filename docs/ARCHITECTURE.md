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
            Ship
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
    EventBus -- "hud:score / shields / attributes / ship / message" --> HudLayer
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
    Spaceship --> Ship
    Spaceship --> CrewMember
    Spaceship --> SlidingDoor
    Spaceship --> AtlasRegistry
    Spaceship --> grid
    Spaceship --> navigation
    Spaceship --> spaceshipBuilder

    CrewMember --> crew
    SlidingDoor --> doors
    spaceshipBuilder --> crew & crewState & doors & itemTable
    crew & doors & navigation & attributes & itemTable & crewState --> blueprintTypes

    HudLayer --> math
    asteroids --> constants
    Scenes -.-> constants
    Entities -.-> constants
```

## Key points

- **Option A architecture:** Phaser owns the game loop and the world. Pixi is a transparent HUD/FX overlay on top. It renders once per Phaser `POST_STEP`.
- **`EventBus`:** the only channel from gameplay to HUD (`hud:score`, `hud:shields`, `hud:attributes`, `hud:ship`, `hud:message`, `hud:clear-message`). `main.ts` wires these events to `overlay.hud`.
- **`spaceship/`:** pure, unit-tested logic with no rendering, rooted at `blueprintTypes`. `entities/` are the Phaser wrappers around it.
- **`PreloadScene`:** loads the atlases through `AtlasRegistry` and builds the ship blueprint with `spaceshipBuilder` before `MainMenu` and `Battle` run.
