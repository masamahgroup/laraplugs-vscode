# LaraPlugs

One extension to find your way around a Laravel project. It works in a plain Laravel project and knows the modules of a LaraPlugs project.

## Open a file from its name

Hold Ctrl (Cmd on a Mac) and click a name, or put the cursor on it and press F12.

| Name | Written as | Opens |
| --- | --- | --- |
| View | `view("welcome")`, `@include("users::includes.card")`, `@extends(…)`, `markdown(…)` | The Blade file |
| Livewire component | `<livewire:users::edit-user-component />`, `@livewire(…)`, `dispatchTo(…)` | The class, or the file when it has no class |
| Blade component | `<x-modal>`, `<x-layouts::app>` | The Blade file, the class, or both |
| Config | `config("app.name")`, `Config::get(…)` | The line of the key |
| Route | `route("login")`, `to_route(…)`, `routeIs(…)` | The line that names the route |
| Env key | `env("APP_NAME")` | The line of the key in `.env` or `.env.example` |

## Know it before you open it

- **Hover** over a name to see which file it opens. A config key also shows its value from the config file.
- **Suggestions** come up while you type a view, component, config, route or env name.
- **Warnings** appear under a view, Livewire component or Blade component that no file stands behind.
- **Quick fix**: press Ctrl+. on the warning of a view to create the missing file.

## Jump between files

| Keys | Goes to |
| --- | --- |
| Alt+O | The view of a Livewire class, or the class of a view |
| Alt+U | Another file of the same use case in a LaraPlugs module: service, interface, facade, DTO, action or test |

## Import a class

Put the cursor on the name of a class and press Alt+I, or right-click it and choose **Import Class**. The `use` line goes to its place in the alphabet, among the ones already there. When several classes have that name, you choose one from a list.

It finds the classes of your project, of its packages and of PHP itself. The project needs its `vendor` folder for this, so run `composer install` first.

## Commands

Press Ctrl+Shift+P and type `LaraPlugs`.

| Command | What it does |
| --- | --- |
| Run an Artisan Command | Lists the Artisan commands of the project and runs the one you choose |
| Run the Tests of This File | Runs the tests that belong to the open file |
| Run Mago on This File | Formats, lints and analyzes the open PHP file |

The first two need `php` on your path. The last one needs `mago` on your path and a `mago.toml` in the project.

## Installed with it

- Laravel Blade Snippets, for the colours of Blade
- Laravel Blade formatter
- PHP Intelephense

You can switch off each of them on its own.

## Your project stays yours

- The hover and the suggestions show only the name of an env key, never its value. Holding Ctrl over a key, or opening it, shows the line of the file itself.
- The PHP of your project runs only when you run an Artisan command or the tests.

## Good to know

A Blade or Livewire component that a package registers from its own code, under a name without a namespace, gets a warning although it works.
