package local.jilian.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.nio.file.Files;
import java.util.UUID;

/** Private read-only provider. Only one random PNG is granted to the selected target. */
public final class PosterProvider extends ContentProvider {
  private static final String NAME = "[a-f0-9]{32}\\.png";
  private static final long LIFETIME = 60 * 60 * 1000L;

  static File folder(Context context) {
    return new File(context.getCacheDir(), "posters");
  }

  static void expire(Context context) {
    File[] files = folder(context).listFiles();
    if (files == null) return;
    for (File file : files) {
      if (file.getName().matches(NAME) &&
          System.currentTimeMillis() - file.lastModified() >= LIFETIME) file.delete();
    }
  }

  static Uri create(Context context, byte[] png) throws IOException {
    expire(context);
    File directory = folder(context);
    if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException();
    String name = UUID.randomUUID().toString().replace("-", "") + ".png";
    Files.write(new File(directory, name).toPath(), png);
    return new Uri.Builder().scheme("content").authority(context.getPackageName() + ".posters")
      .appendPath(name).build();
  }

  private File resolve(Uri uri) {
    String name = uri.getLastPathSegment();
    if (uri.getPathSegments().size() != 1 || name == null || !name.matches(NAME)) return null;
    File file = new File(folder(getContext()), name);
    return file.isFile() && System.currentTimeMillis() - file.lastModified() < LIFETIME ? file : null;
  }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri uri) { return "image/png"; }
  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    File file = resolve(uri);
    if (file == null || !"r".equals(mode)) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
  }

  @Override public Cursor query(Uri uri, String[] projection, String selection,
      String[] args, String order) {
    File file = resolve(uri);
    if (file == null) return null;
    String[] columns = projection == null
      ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : projection;
    MatrixCursor cursor = new MatrixCursor(columns);
    MatrixCursor.RowBuilder row = cursor.newRow();
    for (String column : columns) {
      if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add("日跻训练海报.png");
      else if (OpenableColumns.SIZE.equals(column)) row.add(file.length());
      else row.add(null);
    }
    return cursor;
  }

  @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
  @Override public int update(Uri uri, ContentValues values, String s, String[] args) { throw new UnsupportedOperationException(); }
  @Override public int delete(Uri uri, String s, String[] args) { throw new UnsupportedOperationException(); }
}
