import {HttpErrorResponse} from '@angular/common/http';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MatDialogRef} from '@angular/material/dialog';
import {of, throwError} from 'rxjs';
import {UsersApiService} from '../../services/users-api.service';
import {DeleteAccountDialog} from './delete-account-dialog';

describe('DeleteAccountDialog', () => {
  let fixture: ComponentFixture<DeleteAccountDialog>;
  let deleteMe: ReturnType<typeof vi.fn>;
  let dialogRef: {close: ReturnType<typeof vi.fn>; disableClose: boolean};

  beforeEach(async () => {
    deleteMe = vi.fn(() => of(undefined));
    dialogRef = {close: vi.fn(), disableClose: false};
    TestBed.configureTestingModule({
      providers: [
        {provide: UsersApiService, useValue: {deleteMe}},
        {provide: MatDialogRef, useValue: dialogRef},
      ],
    });
    fixture = TestBed.createComponent(DeleteAccountDialog);
    await fixture.whenStable();
  });

  const el = () => fixture.nativeElement as HTMLElement;

  async function confirmWith(password: string): Promise<void> {
    const input = el().querySelector<HTMLInputElement>('#delete-password')!;
    input.value = password;
    input.dispatchEvent(new Event('input'));
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const failWith = (status: number, code: string) =>
    deleteMe.mockReturnValue(
      throwError(() => new HttpErrorResponse({status, error: {status, code}})),
    );

  it('asks for the password before calling the API', async () => {
    await confirmWith('');
    expect(deleteMe).not.toHaveBeenCalled();
    expect(el().textContent).toContain('Ingresa tu contraseña.');
  });

  it('deletes the account and closes with true', async () => {
    await confirmWith('Actual123');
    expect(deleteMe).toHaveBeenCalledWith({password: 'Actual123'});
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('stays open with the message for a wrong password', async () => {
    failWith(422, 'INVALID_CURRENT_PASSWORD');
    await confirmWith('Mala1234');
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(dialogRef.disableClose).toBe(false);
    expect(el().textContent).toContain('La contraseña actual no es correcta.');
  });

  it('explains that admin accounts cannot be deleted here', async () => {
    failWith(403, 'ADMIN_ACCOUNT');
    await confirmWith('Actual123');
    expect(el().textContent).toContain('Esta cuenta no se puede eliminar desde aquí.');
  });
});
