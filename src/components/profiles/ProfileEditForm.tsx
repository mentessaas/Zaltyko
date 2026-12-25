"use client";

import { useState, FormEvent, useRef } from "react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { type User } from "@supabase/supabase-js";
import { type ProfileRow } from "@/lib/authz";
import { Camera, Upload, X } from "lucide-react";
import { validatePhoneNumber, normalizePhoneNumber, formatPhoneNumber } from "@/lib/validation/phone";

interface ProfileEditFormProps {
  user: User | null;
  profile: ProfileRow | null;
  onUpdated?: (updated: { 
    name: string | null; 
    email: string | null;
    phone: string | null;
    bio: string | null;
    photoUrl: string | null;
  }) => void;
  onCancel?: () => void;
}

export function ProfileEditForm({ user, profile, onUpdated, onCancel }: ProfileEditFormProps) {
  const [name, setName] = useState(profile?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoUploadSuccess, setPhotoUploadSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  /** The email she has asked for. It is not hers here until its mailbox says so. */
  const [askedEmail, setAskedEmail] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const initials = (name || user?.email || "U").slice(0, 2).toUpperCase();

  const handlePhoneChange = (value: string) => {
    setPhone(value);
    if (value.trim()) {
      const validation = validatePhoneNumber(value);
      if (!validation.valid) {
        setPhoneError(validation.error || "Teléfono inválido");
      } else {
        setPhoneError(null);
        if (validation.formatted) {
          setPhone(validation.formatted);
        }
      }
    } else {
      setPhoneError(null);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const acceptedTypes = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
    if (!acceptedTypes.has(file.type)) {
      setError("Solo se permiten imágenes JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError("La imagen no puede ser mayor a 5 MB.");
      event.target.value = "";
      return;
    }

    setIsUploadingPhoto(true);
    setError(null);
    setPhotoUploadSuccess(false);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/profile/upload-photo", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || data.error || "Error al subir la imagen");
      }

      const payload = await response.json();
      const url = payload?.data?.url ?? payload?.url;
      if (!url) {
        throw new Error("No se pudo subir la imagen. Inténtalo de nuevo.");
      }
      setPhotoUrl(url);
      setPhotoUploadSuccess(true);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "Error desconocido") || "Error al subir la imagen");
    } finally {
      setIsUploadingPhoto(false);
      // Reset input
      if (event.target) {
        event.target.value = "";
      }
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setAskedEmail(null);
    setIsSubmitting(true);

    try {
      const updates: { 
        name?: string; 
        email?: string;
        phone?: string | null;
        bio?: string | null;
        photoUrl?: string | null;
      } = {};
      
      if (name.trim() !== (profile?.name ?? "")) {
        updates.name = name.trim();
      }
      
      if (email.trim() !== (user?.email ?? "")) {
        updates.email = email.trim();
      }

      // Validar teléfono antes de enviar
      if (phone.trim()) {
        const validation = validatePhoneNumber(phone);
        if (!validation.valid) {
          setError(validation.error || "Teléfono inválido");
          setIsSubmitting(false);
          return;
        }
        const normalizedPhone = normalizePhoneNumber(phone);
        const currentPhone = profile?.phone ?? null;
        if (normalizedPhone !== currentPhone) {
          updates.phone = normalizedPhone;
        }
      } else {
        const currentPhone = profile?.phone ?? null;
        if (currentPhone !== null) {
          updates.phone = null;
        }
      }

      const currentBio = profile?.bio ?? null;
      const newBio = bio.trim() || null;
      if (newBio !== currentBio) {
        updates.bio = newBio;
      }

      const currentPhotoUrl = profile?.photoUrl ?? null;
      const newPhotoUrl = photoUrl.trim() || null;
      if (newPhotoUrl !== currentPhotoUrl) {
        updates.photoUrl = newPhotoUrl;
      }

      if (Object.keys(updates).length === 0) {
        setError("No hay cambios para guardar");
        setIsSubmitting(false);
        return;
      }

      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updates),
      });

      if (response.status === 429) {
        throw new Error("Has hecho muchos intentos seguidos. Espera unos minutos y prueba otra vez.");
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || data.error || "Error al actualizar el perfil");
      }

      const payload = await response.json();
      const updated = payload?.data ?? payload;
      if (updated.emailChangeRequested) {
        // Not `onUpdated`: it loads the page again, and what she has to do next would be gone.
        setAskedEmail(updates.email ?? null);
        setEmail(updated.email ?? "");
        return;
      }
      setSuccess(true);
      
      if (onUpdated) {
        onUpdated({
          name: updated.name,
          email: updated.email,
          phone: updated.phone ?? null,
          bio: updated.bio ?? null,
          photoUrl: updated.photoUrl ?? null,
        });
      }

      // Reset success message after 2 seconds
      setTimeout(() => {
        setSuccess(false);
        if (onCancel) {
          onCancel();
        }
      }, 2000);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "Error desconocido") || "Error al actualizar el perfil");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Foto de perfil */}
      <div className="flex items-start gap-4">
        <div className="relative">
          <Avatar className="h-20 w-20">
            <AvatarImage src={photoUrl || undefined} alt={name || "Usuario"} />
            <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
              {initials}
            </AvatarFallback>
          </Avatar>
          {photoUrl && (
            <button
              type="button"
              onClick={() => {
                setPhotoUrl("");
                setPhotoUploadSuccess(false);
              }}
              className="absolute -top-2 -right-2 rounded-full bg-destructive p-1 text-white hover:bg-destructive/90"
              disabled={isSubmitting || isUploadingPhoto}
              aria-label="Quitar foto de perfil"
              title="Quitar foto de perfil"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <div className="flex-1 space-y-2">
          <Label>Foto de perfil</Label>
          <div className="flex gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handlePhotoUpload}
              className="hidden"
              disabled={isSubmitting || isUploadingPhoto}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSubmitting || isUploadingPhoto}
            >
              <Upload className="h-4 w-4 mr-2" />
              {isUploadingPhoto ? "Subiendo..." : "Subir foto"}
            </Button>
            <Input
              type="url"
              value={photoUrl}
              onChange={(e) => {
                setPhotoUrl(e.target.value);
                setPhotoUploadSuccess(false);
              }}
              placeholder="O pega una URL de imagen"
              disabled={isSubmitting || isUploadingPhoto}
              className="flex-1"
            />
          </div>
          {photoUploadSuccess && (
            <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400">
              Imagen subida. Pulsa «Guardar cambios» para aplicarla a tu perfil.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Sube una imagen JPG, PNG o WebP (máx. 5 MB) o pega una URL segura. La mostramos optimizada dentro de tu perfil.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Nombre completo</Label>
          <Input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tu nombre completo"
            disabled={isSubmitting}
            required
          />
          <p className="text-xs text-muted-foreground">
            Este nombre aparecerá en tu perfil y en las comunicaciones.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Correo electrónico</Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@email.com"
            disabled={isSubmitting}
            required
          />
          {email.trim() !== (user?.email ?? "") && (
            <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-400">
              Te mandaremos un correo a la dirección nueva para comprobar que es tuya. Hasta que lo confirmes, sigues entrando con la de siempre.
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Este correo se utilizará para iniciar sesión y recibir notificaciones.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone">Teléfono (opcional)</Label>
          <Input
            id="phone"
            type="tel"
            value={formatPhoneNumber(phone)}
            onChange={(e) => handlePhoneChange(e.target.value)}
            placeholder="+34 600 000 000"
            disabled={isSubmitting}
            className={phoneError ? "border-destructive" : ""}
          />
          {phoneError ? (
            <p className="text-xs text-destructive">{phoneError}</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Incluye el código de país (ej: +34 para España, +1 para USA, +52 para México).
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="bio">Biografía (opcional)</Label>
          <Textarea
            id="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Cuéntanos sobre ti..."
            rows={4}
            disabled={isSubmitting}
            maxLength={1000}
          />
          <p className="text-xs text-muted-foreground">
            {bio.length}/1000 caracteres. Una breve descripción sobre ti.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive" role="alert" aria-live="assertive">
          {error}
        </div>
      )}

      {askedEmail && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400" role="status">
          <p className="font-semibold">Falta confirmar tu correo nuevo</p>
          <p className="mt-1">
            Hemos escrito a {askedEmail}: abre ese correo y pulsa el enlace. Si te llega otro al correo de siempre, ábrelo también, porque hacen falta los dos.
          </p>
          <p className="mt-1">
            Hasta entonces sigues entrando con el de siempre. ¿No te llega nada? Mira si está bien escrito y prueba otra vez en unos minutos.
          </p>
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-500/50 bg-green-500/10 p-3 text-sm text-green-700 dark:text-green-400">
          Perfil actualizado correctamente
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Guardando..." : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
