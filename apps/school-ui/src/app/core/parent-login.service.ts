import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';
import { ParentLoginBulkItem, ParentLoginLink } from './parent-login.util';

export interface ParentPasswordResult {
  shopId: string;
  username: string;
  accountCreated: boolean;
}

/** Parent portal logins through account-service. Owner and admin sessions only. */
@Injectable({ providedIn: 'root' })
export class ParentLoginService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/api/v1/accounts/parent-logins`;

  issueLink(username: string): Observable<ParentLoginLink> {
    return this.http.post<ParentLoginLink>(`${this.base}/link`, { username });
  }

  issueLinks(usernames: string[]): Observable<{ results: ParentLoginBulkItem[] }> {
    return this.http.post<{ results: ParentLoginBulkItem[] }>(`${this.base}/links`, { usernames });
  }

  setPassword(username: string, password: string): Observable<ParentPasswordResult> {
    return this.http.post<ParentPasswordResult>(`${this.base}/password`, { username, password });
  }
}