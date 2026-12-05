package com.sugamflow.school.settings.model;

import java.util.ArrayList;
import java.util.List;

/** Per-user pinned favorites and recently visited admin hrefs for the 15-group shell. */
public class UserNavPrefs {

  private List<String> favorites = new ArrayList<>();
  private List<String> recent = new ArrayList<>();

  public List<String> getFavorites() {
    return favorites;
  }

  public void setFavorites(List<String> favorites) {
    this.favorites = favorites == null ? new ArrayList<>() : new ArrayList<>(favorites);
  }

  public List<String> getRecent() {
    return recent;
  }

  public void setRecent(List<String> recent) {
    this.recent = recent == null ? new ArrayList<>() : new ArrayList<>(recent);
  }
}
