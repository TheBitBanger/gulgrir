import json
from datetime import date, time

from django import forms
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db import IntegrityError, transaction
from django.http import HttpResponseBadRequest, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_POST

from ..models import Profile, TimeBucket, TimeBucketAssignment, TimeLayout, UserItem
from ..services.time_assignments import (
    assign_item,
    assign_item_to_top_level,
    ignore_item,
    unassign_item,
    unignore_item,
)
from ..services.time_dashboard import (
    build_bucket_children_map,
    build_bucket_descendants,
    build_bucket_option_list,
)
from ..services.time_dashboard_rules import build_dashboard_context_for_user
from ..services.time_layouts import resolve_default_layout
from ..services.time_selection import SelectionResult, select_from_level_for_user
from ..services.time_windows import build_picker_windows


@login_required
def time_dashboard(request):
    requested_layout_id = request.GET.get("layout")
    selected_bucket_id = request.GET.get("bucket")
    bucket_id = int(selected_bucket_id) if selected_bucket_id else None
    show_zero_time = request.GET.get("show_zero") == "1"
    mode = request.GET.get("mode")
    window_key = request.GET.get("window")
    range_start_raw = request.GET.get("range_start")
    range_end_raw = request.GET.get("range_end")
    expand_depth_raw = request.GET.get("expand_depth")
    sort_dir_raw = request.GET.get("sort_dir")

    def parse_date(value: str | None) -> date | None:
        if not value:
            return None
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None

    def parse_expand_depth(value: str | None) -> int | None:
        if not value:
            return None
        try:
            depth = int(value)
        except ValueError:
            return None
        if depth < 1:
            return None
        return depth

    def parse_sort_dir(value: str | None) -> str | None:
        if not value:
            return None
        if value not in {"asc", "desc"}:
            return None
        return value

    range_start = parse_date(range_start_raw)
    range_end = parse_date(range_end_raw)
    expand_depth = parse_expand_depth(expand_depth_raw)
    sort_dir = parse_sort_dir(sort_dir_raw)
    if range_start and range_end and range_start > range_end:
        range_start, range_end = range_end, range_start

    profile = None
    if request.user.is_authenticated:
        profile, _ = Profile.objects.get_or_create(user=request.user)

    _, resolved_layout = resolve_default_layout(
        user=request.user,
        requested_layout_id=requested_layout_id,
        profile=profile,
        persist_default=True,
    )
    layout_id = str(resolved_layout.id) if resolved_layout else None

    has_time_params = any(
        [
            mode,
            window_key,
            range_start_raw,
            range_end_raw,
            expand_depth_raw,
            sort_dir_raw,
        ]
    )

    if not has_time_params and profile:
        mode = profile.time_dashboard_mode or "last"
        window_key = profile.time_dashboard_window_key or "all_time"
        range_start = profile.time_dashboard_range_start
        range_end = profile.time_dashboard_range_end
        expand_depth = profile.time_dashboard_expand_depth or 3
        sort_dir = profile.time_dashboard_sort_dir or "desc"
        day_cutoff = profile.time_dashboard_day_cutoff
    else:
        day_cutoff = profile.time_dashboard_day_cutoff if profile else time(0, 0)

    if expand_depth is None:
        expand_depth = 3
    if sort_dir is None:
        sort_dir = "desc"
    if day_cutoff is None:
        day_cutoff = time(0, 0)

    resolved_mode = mode if mode in {"last", "range"} else "last"
    resolved_window = window_key or "all_time"
    resolved_range_start = range_start
    resolved_range_end = range_end
    if resolved_mode == "last":
        resolved_range_start = None
        resolved_range_end = None
    elif resolved_mode == "range":
        resolved_window = ""

    if request.GET.get("save_pref") == "1" and profile:
        profile.time_dashboard_mode = resolved_mode
        profile.time_dashboard_window_key = (
            resolved_window if resolved_mode == "last" else ""
        )
        profile.time_dashboard_range_start = (
            resolved_range_start if resolved_mode == "range" else None
        )
        profile.time_dashboard_range_end = (
            resolved_range_end if resolved_mode == "range" else None
        )
        profile.time_dashboard_expand_depth = expand_depth
        profile.time_dashboard_sort_dir = sort_dir
        profile.time_dashboard_day_cutoff = day_cutoff
        profile.save(
            update_fields=[
                "time_dashboard_mode",
                "time_dashboard_window_key",
                "time_dashboard_range_start",
                "time_dashboard_range_end",
                "time_dashboard_expand_depth",
                "time_dashboard_sort_dir",
                "time_dashboard_day_cutoff",
            ]
        )

    selected_window_key = None
    selected_range_start = None
    selected_range_end = None
    if resolved_mode == "range":
        selected_range_start = resolved_range_start
        selected_range_end = resolved_range_end
    elif resolved_mode == "last":
        selected_window_key = resolved_window

    context = build_dashboard_context_for_user(
        user=request.user,
        layout_id=layout_id,
        bucket_id=bucket_id,
        show_zero_time=show_zero_time,
        selected_window_key=selected_window_key,
        selected_range_start=selected_range_start,
        selected_range_end=selected_range_end,
        expand_depth=expand_depth,
        sort_dir=sort_dir,
        day_cutoff=day_cutoff,
        default_layout_id=profile.time_default_layout_id if profile else None,
    )
    context["time_mode"] = resolved_mode
    context["time_window"] = resolved_window
    context["range_start"] = resolved_range_start
    context["range_end"] = resolved_range_end
    context["expand_depth"] = expand_depth
    context["sort_dir"] = sort_dir
    context["day_cutoff"] = day_cutoff
    return render(request, "tracker/time_dashboard.html", context)


@login_required
def time_settings(request):
    profile = None
    if request.user.is_authenticated:
        profile, _ = Profile.objects.get_or_create(user=request.user)
    layouts, layout = resolve_default_layout(
        user=request.user,
        requested_layout_id=request.GET.get("layout"),
        profile=profile,
        persist_default=True,
    )

    buckets: list[TimeBucket] = []
    if layout:
        buckets = list(
            TimeBucket.objects.filter(layout=layout).select_related("parent")
        )

    bucket_options = []
    bucket_management: list[dict[str, object]] = []
    assigned_items_by_bucket: dict[int, list[TimeBucketAssignment]] = {}
    if layout:
        bucket_options = build_bucket_option_list(buckets)
        bucket_children = build_bucket_children_map(buckets)
        bucket_descendants = build_bucket_descendants(buckets)
        assignments = list(
            TimeBucketAssignment.objects.filter(
                layout=layout,
                bucket__isnull=False,
                assignment_mode=TimeBucketAssignment.Mode.BUCKET,
            ).select_related("bucket", "user_item__item")
        )
        for assignment in assignments:
            if assignment.bucket_id is None:
                continue
            assigned_items_by_bucket.setdefault(assignment.bucket_id, []).append(
                assignment
            )
        for items in assigned_items_by_bucket.values():
            items.sort(key=lambda row: row.user_item.display_title.lower())

        def build_bucket_management(parent_id: int | None, depth: int) -> None:
            for bucket in bucket_children.get(parent_id, []):
                exclude_ids = {bucket.id} | bucket_descendants.get(bucket.id, set())
                bucket_management.append(
                    {
                        "bucket": bucket,
                        "depth": depth,
                        "has_children": bool(bucket_children.get(bucket.id)),
                        "items": assigned_items_by_bucket.get(bucket.id, []),
                        "parent_options": build_bucket_option_list(
                            buckets, exclude_ids=exclude_ids
                        ),
                    }
                )
                build_bucket_management(bucket.id, depth + 1)

        build_bucket_management(None, 0)

    return render(
        request,
        "tracker/time_settings.html",
        {
            "layouts": layouts,
            "layout": layout,
            "buckets": buckets,
            "bucket_options": bucket_options,
            "bucket_management": bucket_management,
            "selector_windows": [
                {"key": w.key, "label": w.label}
                for w in build_picker_windows(
                    cutoff_time=profile.time_dashboard_day_cutoff if profile else None
                )
            ],
            "profile": profile,
        },
    )


@require_POST
@login_required
def time_dashboard_preferences_update(request):
    next_url = request.POST.get("next")
    mode = request.POST.get("mode")
    window_key = request.POST.get("window")
    range_start_raw = request.POST.get("range_start")
    range_end_raw = request.POST.get("range_end")
    expand_depth_raw = request.POST.get("expand_depth")
    sort_dir_raw = request.POST.get("sort_dir")
    day_cutoff_raw = request.POST.get("day_cutoff")

    def parse_date(value: str | None) -> date | None:
        if not value:
            return None
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None

    def parse_expand_depth(value: str | None) -> int:
        if not value:
            return 3
        try:
            depth = int(value)
        except ValueError:
            return 3
        return depth if depth > 0 else 3

    def parse_sort_dir(value: str | None) -> str:
        return value if value in {"asc", "desc"} else "desc"

    def parse_day_cutoff(value: str | None) -> time:
        if not value:
            return time(0, 0)
        try:
            return time.fromisoformat(value)
        except ValueError:
            return time(0, 0)

    range_start = parse_date(range_start_raw)
    range_end = parse_date(range_end_raw)
    if range_start and range_end and range_start > range_end:
        range_start, range_end = range_end, range_start

    response = redirect("time_settings")
    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        response = redirect(next_url)

    try:
        day_from = forms.TimeField().clean(request.POST.get("day_from"))
    except forms.ValidationError:
        messages.error(
            request,
            "Show my day from: Enter a time of day, such as 08:00. Nothing was saved.",
        )
        return response

    profile, _ = Profile.objects.get_or_create(user=request.user)
    profile.time_dashboard_mode = mode if mode in {"last", "range"} else "last"
    profile.time_dashboard_window_key = (
        window_key if profile.time_dashboard_mode == "last" else ""
    )
    profile.time_dashboard_range_start = (
        range_start if profile.time_dashboard_mode == "range" else None
    )
    profile.time_dashboard_range_end = (
        range_end if profile.time_dashboard_mode == "range" else None
    )
    profile.time_dashboard_expand_depth = parse_expand_depth(expand_depth_raw)
    profile.time_dashboard_sort_dir = parse_sort_dir(sort_dir_raw)
    profile.time_dashboard_day_cutoff = parse_day_cutoff(day_cutoff_raw)
    profile.time_dashboard_day_from = day_from
    profile.save(
        update_fields=[
            "time_dashboard_mode",
            "time_dashboard_window_key",
            "time_dashboard_range_start",
            "time_dashboard_range_end",
            "time_dashboard_expand_depth",
            "time_dashboard_sort_dir",
            "time_dashboard_day_cutoff",
            "time_dashboard_day_from",
        ]
    )
    return response


@require_POST
@login_required
def time_level_select(request):
    layout_id = request.POST.get("layout_id")
    window_key = request.POST.get("time_window")
    mode = request.POST.get("mode")
    range_start_raw = request.POST.get("range_start")
    range_end_raw = request.POST.get("range_end")
    bucket_id = request.POST.get("bucket_id")
    if not layout_id:
        return HttpResponseBadRequest("Missing layout")
    try:
        layout_id_int = int(layout_id)
    except ValueError:
        return HttpResponseBadRequest("Invalid layout")
    current_bucket_id = int(bucket_id) if bucket_id else None

    def parse_date(value: str | None) -> date | None:
        if not value:
            return None
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None

    range_start = parse_date(range_start_raw)
    range_end = parse_date(range_end_raw)
    if range_start and range_end and range_start > range_end:
        range_start, range_end = range_end, range_start

    selected_range_start = None
    selected_range_end = None
    if mode == "range":
        selected_range_start = range_start
        selected_range_end = range_end

    try:
        profile, _ = Profile.objects.get_or_create(user=request.user)
        payload = select_from_level_for_user(
            user=request.user,
            layout_id=layout_id_int,
            bucket_id=current_bucket_id,
            time_window_key=window_key,
            range_start=selected_range_start,
            range_end=selected_range_end,
            day_cutoff=profile.time_dashboard_day_cutoff,
        )
    except ValueError as exc:
        return HttpResponseBadRequest(str(exc))

    if payload is None:
        empty_payload: SelectionResult = {
            "id": 0,
            "title": "Nothing to select at this level.",
            "kind": "item",
            "url": reverse("time_dashboard"),
        }
        payload = empty_payload

    response = JsonResponse(payload)
    response["HX-Trigger"] = json.dumps({"action-toast": payload})
    return response


@require_POST
@login_required
def time_layout_create(request):
    next_url = request.POST.get("next")
    name = (request.POST.get("layout_name") or "").strip()
    description = (request.POST.get("layout_description") or "").strip()
    if not name:
        messages.error(request, "Layout name is required.")
        return redirect("time_dashboard")

    try:
        layout = TimeLayout.objects.create(
            user=request.user, name=name, description=description
        )
    except IntegrityError:
        messages.error(request, "Layout name already exists.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("time_dashboard")

    messages.success(request, "Layout created.")
    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return redirect(f"{reverse('time_settings')}?layout={layout.id}")
    return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")


@require_POST
@login_required
def time_layout_update(request):
    next_url = request.POST.get("next")
    layout_id = request.POST.get("layout_id")
    name = (request.POST.get("layout_name") or "").strip()
    description = (request.POST.get("layout_description") or "").strip()
    if not layout_id:
        messages.error(request, "Layout not found.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("time_dashboard")

    layout = get_object_or_404(TimeLayout, id=layout_id, user=request.user)
    if not name:
        messages.error(request, "Layout name is required.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    layout.name = name
    layout.description = description
    try:
        layout.save(update_fields=["name", "description"])
    except IntegrityError:
        messages.error(request, "Layout name already exists.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    messages.success(request, "Layout updated.")
    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return redirect(next_url)
    return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")


@require_POST
@login_required
def time_layout_delete(request):
    next_url = request.POST.get("next")
    layout_id = request.POST.get("layout_id")
    if not layout_id:
        messages.error(request, "Layout not found.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("time_dashboard")

    layout = get_object_or_404(TimeLayout, id=layout_id, user=request.user)
    layout.delete()
    messages.success(request, "Layout deleted.")
    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return redirect(next_url)
    return redirect("time_dashboard")


@require_POST
@login_required
def time_bucket_create(request):
    next_url = request.POST.get("next")
    layout_id = request.POST.get("layout_id")
    name = (request.POST.get("bucket_name") or "").strip()
    parent_id = request.POST.get("parent_id") or None
    if not layout_id:
        messages.error(request, "Layout not found.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("time_dashboard")
    if not name:
        messages.error(request, "Bucket name is required.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("time_dashboard")

    layout = get_object_or_404(TimeLayout, id=layout_id, user=request.user)
    parent = None
    if parent_id:
        parent = get_object_or_404(TimeBucket, id=parent_id, layout=layout)

    try:
        TimeBucket.objects.create(layout=layout, name=name, parent=parent)
    except IntegrityError:
        messages.error(request, "Bucket name already exists under that parent.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    messages.success(request, "Bucket created.")
    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return redirect(next_url)
    return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")


@require_POST
@login_required
def time_bucket_update(request):
    next_url = request.POST.get("next")
    layout_id = request.POST.get("layout_id")
    bucket_id = request.POST.get("bucket_id")
    name = (request.POST.get("bucket_name") or "").strip()
    parent_id = request.POST.get("parent_id") or None
    if not layout_id or not bucket_id:
        messages.error(request, "Bucket not found.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("time_dashboard")

    layout = get_object_or_404(TimeLayout, id=layout_id, user=request.user)
    bucket = get_object_or_404(TimeBucket, id=bucket_id, layout=layout)
    if not name:
        messages.error(request, "Bucket name is required.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    parent = None
    if parent_id:
        parent = get_object_or_404(TimeBucket, id=parent_id, layout=layout)

    if parent is not None and parent.id == bucket.id:
        messages.error(request, "Bucket cannot be its own parent.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    buckets = list(TimeBucket.objects.filter(layout=layout).select_related("parent"))
    descendants = build_bucket_descendants(buckets)
    if parent is not None and parent.id in descendants.get(bucket.id, set()):
        messages.error(request, "Bucket cannot be moved under its descendant.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    bucket.name = name
    bucket.parent = parent
    try:
        bucket.save(update_fields=["name", "parent"])
    except IntegrityError:
        messages.error(request, "Bucket name already exists under that parent.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    messages.success(request, "Bucket updated.")
    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return redirect(next_url)
    return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")


@require_POST
@login_required
def time_bucket_delete(request):
    next_url = request.POST.get("next")
    layout_id = request.POST.get("layout_id")
    bucket_id = request.POST.get("bucket_id")
    delete_mode = request.POST.get("delete_mode") or "promote"
    if not layout_id or not bucket_id:
        messages.error(request, "Bucket not found.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect("time_dashboard")

    layout = get_object_or_404(TimeLayout, id=layout_id, user=request.user)
    bucket = get_object_or_404(TimeBucket, id=bucket_id, layout=layout)

    if delete_mode not in {"promote", "cascade"}:
        messages.error(request, "Delete mode is invalid.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    if delete_mode == "cascade":
        bucket.delete()
        messages.success(request, "Bucket and its children deleted.")
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    with transaction.atomic():
        TimeBucket.objects.filter(layout=layout, parent=bucket).update(
            parent=bucket.parent
        )
        bucket.delete()

    messages.success(request, "Bucket deleted and children promoted.")
    if next_url and url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return redirect(next_url)
    return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")


@require_POST
@login_required
def time_assignment_update(request):
    layout_id = request.POST.get("layout_id")
    item_id = request.POST.get("item_id")
    action = request.POST.get("action")
    next_url = request.POST.get("next")
    if not layout_id or not item_id or not action:
        return redirect("time_dashboard")

    layout = get_object_or_404(TimeLayout, id=layout_id, user=request.user)
    user_item = get_object_or_404(UserItem, id=item_id, user=request.user)

    def response_redirect():
        if next_url and url_has_allowed_host_and_scheme(
            next_url,
            allowed_hosts={request.get_host()},
            require_https=request.is_secure(),
        ):
            return redirect(next_url)
        return redirect(f"{reverse('time_dashboard')}?layout={layout.id}")

    if action == "ignore":
        ignore_item(layout, user_item)
        return response_redirect()

    if action == "unignore":
        unignore_item(layout, user_item)
        return response_redirect()

    if action == "unassign":
        unassign_item(layout, user_item)
        return response_redirect()

    if action == "assign":
        bucket_id = request.POST.get("bucket_id")
        if not bucket_id:
            return response_redirect()
        if bucket_id == "__top__":
            assign_item_to_top_level(layout, user_item)
            return response_redirect()
        bucket = get_object_or_404(TimeBucket, id=bucket_id, layout=layout)
        assign_item(layout, user_item, bucket)
        return response_redirect()

    return response_redirect()
