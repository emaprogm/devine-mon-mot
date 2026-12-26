// Pas de fenêtre de console sous Windows dans la version finale.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    devine_mon_mot_lib::run()
}
