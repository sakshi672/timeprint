#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod app;
mod store;
#[cfg(test)]
mod store_tests;
mod validation;

fn main() {
    app::run();
}
