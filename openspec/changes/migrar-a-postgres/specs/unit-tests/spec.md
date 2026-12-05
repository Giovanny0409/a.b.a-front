## MODIFIED Requirements

### Requirement: Pruebas del back con un comando
El back SHALL tener un proyecto de pruebas xUnit en `tests/BackendAba.Tests` incluido en
`backend-aba.sln`, y `dotnet test` desde la raíz del repo SHALL compilar y correr todas las pruebas. Las
pruebas SHALL usar un PostgreSQL desechable levantado con Testcontainers, con una base propia por prueba,
y nunca la base de desarrollo. Correrlas SHALL requerir solo Docker abierto.

#### Scenario: Corrida de las pruebas del back
- **WHEN** se ejecuta `dotnet test` en `a.b.a-back` con Docker abierto
- **THEN** se ejecutan todas las pruebas contra un PostgreSQL desechable sin tocar la base de desarrollo, y el proceso termina con código 0 si todas pasan

#### Scenario: El proyecto web no compila las pruebas
- **WHEN** se ejecuta `dotnet build backend-aba.csproj` o `dotnet run`
- **THEN** los archivos de `tests/` no forman parte del ensamblado de la API
